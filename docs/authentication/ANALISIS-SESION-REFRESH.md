# Análisis Auth KONTI — sesión, refresh, pool y multi-tab

**Fecha:** 2026-12-02  
**Alcance:** Frontend (`fleet-management`) + API (`back-fleet-management`) en Vercel + Prisma Postgres Free.  
**Objetivo:** Explicar por qué hay `DB_POOL_EXHAUSTED`, por qué la sesión “se cierra sola”, y qué está mal en el diseño actual del refresh.

Relacionados: [DECISIONS.md](./DECISIONS.md) (D4/D5), [PENDING.md](./PENDING.md).

---

## 1. Resumen ejecutivo

Hay **dos problemas distintos** que se confunden en la UI:

| Síntoma | Causa real | ¿Tabs abren conexiones DB? |
|---------|------------|----------------------------|
| `503 DB_POOL_EXHAUSTED` | Cada HTTP autenticado hace 3–4 queries de AuthGuard (cache off) + requests en paralelo + pool Free pequeño | **No.** Las tabs solo generan HTTP. |
| Te echa al login | Antes: F5 = refresh rotatorio + 403 CSRF → logout. Ahora (qa): F5 = `POST /auth/restore` sin rotar; interceptor Alt A no limpia en 403 | Rotación queda en `/auth/refresh` (access expirado) |

El **singleton de Prisma está bien** (un `PrismaClient` = un pool reutilizable). Lo que no tiene sentido de producto es: **rotar refresh en cada recarga**.

---

## 2. Arquitectura actual de sesión

### 2.1 Piezas

```text
Browser (SPA Angular)
  ├── accessToken     → memoria (señal AuthService)     [D5]
  ├── csrfToken       → sessionStorage                  [D5]
  └── refresh         → cookie HttpOnly (API)           [D4]

API Nest (Vercel Fluid)
  ├── AuthController  /auth/login|refresh|logout|…
  ├── AccessSessionService + AuthGuard (revalida familia)
  ├── AccessSessionCache (TTL default 0 = OFF)
  └── PrismaService singleton → pool connection_limit=5

Prisma Postgres (Marketplace Free)
  ├── Directo:  db.prisma.io          (migraciones)
  └── Pooled:   pooled.db.prisma.io   (app)  techo = 10 conexiones
```

### 2.2 Decisiones vigentes (docs)

| ID | Decisión |
|----|----------|
| **D4** | Refresh en cookie HttpOnly + CSRF (`X-XSRF-TOKEN`). Access en body + Bearer. |
| **D5** | No refresh en `localStorage`. Access **solo memoria**. F5 → `POST /auth/restore` (A3, sin rotar) + CSRF JSON. Access expirado → `POST /auth/refresh` (rota). CSRF en `sessionStorage`. |

Fuente: [DECISIONS.md](./DECISIONS.md).

### 2.3 Lifetimes

| Token | Default | Variable |
|-------|---------|----------|
| Access JWT | **15m** | `JWT_EXPIRES_IN` |
| Refresh JWT | **7d** | `JWT_REFRESH_EXPIRES_IN` |
| Cache AuthGuard | **15000** (local/example; `0` = off) | `AUTH_SESSION_CACHE_TTL_MS` — ver [CACHE-AUTHGUARD-TTL.md](./CACHE-AUTHGUARD-TTL.md) |

---

## 3. Flujo actual (lo que hace el código)

### 3.1 Login

1. `POST /auth/login` → access en JSON + cookie `konti_refresh` + CSRF.
2. Front: `AuthService.setSession` → access en memoria, CSRF en `sessionStorage`.

### 3.2 Cada carga de la app (F5 / nueva pestaña)

```text
provideAppInitializer
  → AuthService.restoreSession()
    → SIEMPRE authRepo.refresh()   // POST /auth/refresh
      → Backend ROTA el refresh (one-time)
      → Nuevo access + nueva cookie
```

Archivos:

- Front: `fleet-management/src/app/app.config.ts`
- Front: `fleet-management/src/app/core/auth/auth.service.ts` → `restoreSession()`
- Back: `src/modules/identity/application/refresh-session.use-case.ts` → `$transaction` + rotación + `revokeFamily` si reuso

### 3.3 Request API autenticada

```text
HTTP → apiAuthInterceptor (Bearer + X-Business-Id)
     → AuthGuard
          → AccessSessionService.resolveContext
               (si cache miss):
               1) authRefreshSession.findFirst (familia activa)
               2) user.findUnique + memberships + business
               3) roles/permissions (+1 si SUPER_ADMIN con negocio)
     → Use case / query de negocio
```

Con `AUTH_SESSION_CACHE_TTL_MS=0`: **3–4 queries DB por cada HTTP**, además de la query de negocio.

### 3.4 401 → interceptor

```text
401 (no login/refresh/logout)
  → refreshSession()
  → OK: reintenta con nuevo Bearer
  → CUALQUIER error (401, 403, 503 pool, red): clearSession() → /auth/login
```

Archivo: `fleet-management/src/app/core/http/api-auth-refresh.interceptor.ts`.

**Bug de producto:** un 503 de pool se interpreta como “sesión muerta”.

### 3.5 Multi-tab (misma sesión)

```text
Tab A y Tab B boot casi juntos
  ambas POST /auth/refresh con cookie T0

Tab A gana: T0 revocado, T1 activo
Tab B llega con T0 (ya revoked)
  → reuse detection → revokeFamily
  → T1 también muerto
  → siguientes APIs 401 → interceptor → clearSession
```

Confirmado por test de integración: `test/auth-sessions.int.spec.ts` (“dos refresh concurrentes…”).

`refreshInFlight` solo deduplica **dentro de una pestaña**. No hay `BroadcastChannel` / `navigator.locks`.

---

## 4. Modelo mental: singleton vs conexiones vs tabs

### 4.1 Qué hace el singleton (correcto)

```text
N peticiones HTTP
  → 1 proceso Node / isolate
      → 1 PrismaClient (singleton)
          → pool de hasta 5 conexiones REUTILIZADAS
```

- Singleton ≠ “una sola conexión para siempre”.
- Singleton = “un solo dueño del pool”; las conexiones se prestan mientras corre una query y se devuelven.

### 4.2 Qué NO hacen las tabs

Las tabs **no abren sockets a Postgres**. Solo abren HTTP al API.  
Una sola tab con `forkJoin` de 5 APIs ya puede ocupar los 5 slots del pool (cada una con AuthGuard de 3–4 queries).

### 4.3 Por qué las tabs “importan” igual

No por la DB, sino porque **cada boot dispara un refresh rotativo** sobre la misma cookie. Eso es un fallo de diseño de sesión, no de pooling.

```mermaid
flowchart LR
  subgraph ok [Correcto]
    S[PrismaClient singleton]
    P[Pool 5 conexiones reutilizadas]
    S --> P
  end
  subgraph bad [Mal hoy]
    H1[HTTP 1]
    H2[HTTP 2]
    H3[HTTP N]
    H1 --> A1[AuthGuard 3-4 queries]
    H2 --> A2[AuthGuard 3-4 queries]
    H3 --> A3[AuthGuard 3-4 queries]
    A1 --> P
    A2 --> P
    A3 --> P
  end
```

---

## 5. Proveedor DB y techo real

| Dato | Valor |
|------|--------|
| Proveedor | Prisma Postgres (Vercel Marketplace), no Neon |
| Plan Free | **10** conexiones pooled; 10 directas (5 reservadas plataforma) |
| Runtime app | Debe usar `DATABASE_URL_POOLED` → `pooled.db.prisma.io` |
| Cliente en Vercel | `connection_limit=5`, `pool_timeout=20` por isolate |

Subir `connection_limit` a 10–20 en Free **sin upgrade** empeora el techo global (varios isolates × N > 10).

Docs Prisma: [Connection pooling](https://www.prisma.io/docs/postgres/database/connection-pooling).

P2024 se mapea a `503 DB_POOL_EXHAUSTED` en `src/shared/errors/http-exception.filter.ts`.  
Errores de TX (“Unable to start a transaction…”) hoy a veces salen como 500 “Error no controlado”.

---

## 6. Evidencia en producción (Vercel)

Errores observados (runtime errors del proyecto `back-fleet-management`):

- `Pool Prisma agotado (P2024)` en `POST /auth/login` y en AuthGuard (`authRefreshSession.findFirst`).
- `Transaction API error: Unable to start a transaction…` en `RefreshSessionUseCase` y `LogoutUseCase`.
- Mensaje típico: `connection pool timeout: 20, connection limit: 5`.

Conclusión: con un solo tester ya se satura si hay refresh + varios HTTP autenticados en paralelo y cache off.

---

## 7. Qué está mal (priorizado)

### P0 — Refresh en cada F5 (no tiene sentido de producto)

- Access solo en memoria → F5 obliga a refresh.
- Refresh siempre **rota** → multi-tab / doble F5 puede matar la familia.
- Debería: **restaurar access sin rotar** si aún es válido; rotar ~cada 15–20m o ante 401.

### P0 — Interceptor cierra sesión ante 503

- Saturación DB ≠ sesión inválida.
- Solo 401/403 definitivos del refresh deberían hacer `clearSession`.

### P1 — AuthGuard sin cache

- TTL 0 → 3–4 queries por HTTP.
- Activa presión de pool aunque el singleton esté bien.

### P2 — Refresh TX retiene conexión

- `jwt.signAsync` dentro de `$transaction` alarga el hold del slot del pool.

### P2 — UI muy paralela en frío

- Dashboard `forkJoin` de 5 repos → 5 AuthGuard a la vez ≈ llena `limit=5`.

---

## 8. Diseño propuesto (enfoque acordado)

### 8.1 Principio

> Refresh **periódico / por vencimiento**, no en cada recarga.  
> Misma sesión + varias tabs = una sola rotación coordinada.

### 8.2 Comportamiento

```text
Boot / F5
  → ¿access en sessionStorage y no expirado?
       SÍ  → hidratar memoria, 0 HTTP
       NO  → una tab gana lock → POST /auth/refresh → guardar access+expiry+csrf
            → Broadcast a otras tabs

Mientras la app está abierta
  → Timer ~80% del TTL del access (p. ej. 15m → ~12m; o access 20m → ~16m)
  → Un solo refresh silencioso

API 401
  → refresh deduplicado (multi-tab)
  → 401/403 del refresh → login
  → 503/red → NO clearSession
```

```mermaid
flowchart TD
  boot[App boot / F5] --> readSS{access en sessionStorage y no expirado?}
  readSS -->|sí| useMem[setSession en memoria sin HTTP]
  readSS -->|no| needRefresh[Una tab gana el lock]
  needRefresh --> refresh[POST /auth/refresh rota]
  refresh --> saveSS[Guardar access+expiry+csrf]
  saveSS --> broadcast[Broadcast a otras tabs]
  useMem --> timer[Timer silencioso al 80% del TTL]
  timer --> needRefresh
  api401[API 401] --> needRefresh
```

### 8.3 Almacenamiento

| Dato | Dónde | Notas |
|------|-------|--------|
| Access + `expiresAt` | `sessionStorage` | Sobrevive F5; muere al cerrar pestaña. Enmienda D5. |
| CSRF | `sessionStorage` | Ya existe. |
| Refresh | Cookie HttpOnly | Sin cambio (D4). Nunca `localStorage`. |

### 8.4 Backend en el pase de auth

- **No** hace falta un endpoint nuevo si el front deja de refrescar en cada F5.
- Secundario (después del fix de sesión): cache AuthGuard 15s; JWT fuera de la TX; mapear timeout TX → 503.

### 8.5 Enmienda documental D5

| Antes | Después |
|-------|---------|
| Access solo memoria; restore = siempre refresh | Access en `sessionStorage` con expiry; restore sin HTTP si válido; refresh proactivo / 401; coordinación multi-tab |

---

## 9. Mapa de archivos clave

### Frontend (`fleet-management`)

| Archivo | Rol |
|---------|-----|
| `src/app/core/auth/auth.service.ts` | Sesión, `restoreSession`, `refreshSession`, `clearSession` |
| `src/app/core/auth/auth-csrf.ts` | CSRF en `sessionStorage` |
| `src/app/app.config.ts` | `provideAppInitializer` → restore |
| `src/app/core/http/api-auth.interceptor.ts` | Bearer + business |
| `src/app/core/http/api-auth-refresh.interceptor.ts` | 401 → refresh → clearSession |
| `src/environments/environment.ts` | `useHttpBackend` + API Vercel |

### Backend (`back-fleet-management`)

| Archivo | Rol |
|---------|-----|
| `src/modules/identity/application/refresh-session.use-case.ts` | Rotación + reuse → revokeFamily |
| `src/modules/identity/application/logout.use-case.ts` | Revoca familia |
| `src/shared/authorization/access-session.service.ts` | Revalidación por request |
| `src/shared/authorization/access-session.cache.ts` | Cache (off si TTL≤0) |
| `src/shared/authorization/auth.guard.ts` | Guard autenticado |
| `src/shared/database/prisma.service.ts` | URL pooled + limit 5 |
| `src/shared/errors/http-exception.filter.ts` | P2024 → DB_POOL_EXHAUSTED |
| `docs/authentication/DECISIONS.md` | D4 / D5 |

---

## 10. Criterios de éxito (cuando se implemente)

- [ ] F5 con access aún válido: **0** llamadas a `POST /auth/refresh`.
- [ ] Sesión >20 min en una tab: a lo sumo refreshes periódicos; sin login forzado.
- [ ] Dos tabs misma sesión: sin `revokeFamily` mutuo.
- [ ] 503 en refresh: la acción puede fallar; **sesión intacta**.
- [ ] (Secundario) Cache auth caliente: AuthGuard ≈ 0 queries DB en ≤15s.

---

## 11. Fuera de alcance inmediato

- Upgrade Prisma a Starter (solo si tras el arreglo de auth sigue habiendo P2024 con usuarios reales).
- Subir `connection_limit` en Free.
- Endpoint backend “restore sin rotar” (opcional más adelante).
- Cambios amplios de dashboard/`forkJoin` (mitigación menor).

---

## 12. Conclusión

1. **Singleton OK.** No se abre una conexión por tab ni por request de por vida.
2. **Pool se llena** porque AuthGuard hace demasiada DB por HTTP + paralelismo + techo Free.
3. **Sesión se cae** porque el diseño actual **refresca (y rota) en cada boot**, y el interceptor trata cualquier fallo de refresh como logout.
4. El arreglo de producto es: **access recuperable tras F5 sin rotar; refresh ~cada 15–20m / 401; multi-tab coordinado.**
