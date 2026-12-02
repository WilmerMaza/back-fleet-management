# AUDITORÍA ARQUITECTÓNICA INTEGRAL — KONTI

## Autenticación, sesiones, conexiones DB, concurrencia y complejidad arquitectónica

**Modo:** solo lectura · **Fecha:** 2026-12-02  
**Repos:** `fleet-management` + `back-fleet-management`  
**Alcance verificado en código:** AuthService, interceptores, guards, AuthController, use cases, AccessSession*, PrismaService, cookies, tests de sesión, D4/D5.

Relacionados: [DECISIONS.md](./DECISIONS.md) · [PENDING.md](./PENDING.md) · [ANALISIS-SESION-REFRESH.md](./ANALISIS-SESION-REFRESH.md)

---

## 1. Resumen ejecutivo

La autenticación de KONTI es **coherente con D4/D5** y razonable para un SaaS multi-tenant temprano: refresh en cookie HttpOnly, CSRF double-submit, access en memoria, rotación de refresh con detección de reuso.

Los dolores actuales no vienen de “falta de BroadcastChannel/Redis”, sino de tres hechos comprobados:

1. **Cada F5 llama `POST /auth/refresh`** y ese endpoint **rota** el refresh (`restoreSession` → `RefreshSessionUseCase`).
2. **Dos refreshes concurrentes del mismo token** pueden terminar en `revokeFamily` (test de integración lo demuestra) → sensación de “sesión que se cae sola”.
3. **AuthGuard, con cache off (TTL=0), hace 3–4 llamadas Prisma por request** autenticado; con UI en paralelo y `connection_limit=5` en Vercel, el pool Free (10 pooled) se satura con facilidad → `P2024` / `DB_POOL_EXHAUSTED`.

**Corrección a la auditoría previa:** el interceptor **no** cierra sesión ante 503/500/red de una API cualquiera. Solo actúa en **401**; el cierre ocurre si, tras ese 401, el **refresh falla** (incluido un 503 del propio refresh).

**Recomendación de etapa:** Nivel A (MVP seguro) — corregir restore/F5 y clasificación de errores del refresh; activar cache corto de sesión; no meter BroadcastChannel, Web Locks, Redis ni timers complejos todavía.

---

## 2. Arquitectura actual (real)

```mermaid
flowchart TB
  subgraph fe [Frontend Angular]
    Init[provideAppInitializer restoreSession]
    AS[AuthService session signal]
    CS[sessionStorage CSRF]
    IA[apiAuthInterceptor Bearer]
    IR[apiAuthRefreshInterceptor solo 401]
    IC[apiCsrfInterceptor X-XSRF-TOKEN]
    Cred[apiCredentials withCredentials]
    Init --> AS
    AS --> CS
    Cred --> IC --> IA --> IR
  end

  subgraph be [Backend Nest Vercel]
    AC[AuthController]
    Login[LoginUseCase]
    Refresh[RefreshSessionUseCase TX + rotate]
    Logout[LogoutUseCase]
    Guard[AuthGuard]
    Acc[AccessSessionService]
    Cache[AccessSessionCache TTL 0]
    Perm[PermissionResolverService]
    Prisma[PrismaService singleton pool 5]
    AC --> Login
    AC --> Refresh
    AC --> Logout
    Guard --> Acc
    Acc --> Cache
    Acc --> Perm
    Acc --> Prisma
    Refresh --> Prisma
  end

  subgraph db [Prisma Postgres Free]
    Pooled[pooled.db.prisma.io max 10]
    Prisma --> Pooled
  end

  AS -->|POST /auth/refresh cookie| AC
  IR -->|401 then refresh| AC
  IA -->|API + Bearer| Guard
```

### Flujo comprobado

| Paso | Qué ocurre | Evidencia |
|------|------------|-----------|
| Login | Password/Google → `SessionIssuer.issue` (nueva `familyId`) → cookies refresh+CSRF + access en JSON | `login.use-case.ts`, `auth-cookies.ts`, `AuthService.login` |
| Sesión en front | Access + user/business en **memoria**; CSRF en **sessionStorage**; refresh **no** en front (cookie) | `auth.service.ts`, `auth-csrf.ts` |
| F5 | `restoreSession()` **siempre** `POST /auth/refresh` si `useHttpBackend` | `app.config.ts`, `auth.service.ts` |
| Access expira (~15m) | No hay timer; la API responde 401 → interceptor refresca una vez | `jwt.config.ts`, `api-auth-refresh.interceptor.ts` |
| Refresh | Rotación one-time; reuso → `revokeFamily` | `refresh-session.use-case.ts`, `auth-sessions.int.spec.ts` |
| Logout | Revoca familia + limpia cookies | `logout.use-case.ts`, `clearSessionCookies` |
| Autorización | AuthGuard revalida familia + user + roles en BD (cache off) | `access-session.service.ts` |

### Filosofía aplicada

KONTI no es una entidad financiera ni un sistema de millones de TPS. Se audita para usuarios actuales, infraestructura contratada, seguridad multi-tenant necesaria y mantenibilidad. Principios: **KISS**, **YAGNI**, **DRY** sin abstracciones vanas, **SOLID** donde aporte, **Security by Design** sin sacrificar controles esenciales.

---

## 3. Hallazgos comprobados

Leyenda: **H** = hecho · **R** = reproducible (test/logs) · **P** = potencial · **Hip** = hipótesis · **Rec** = recomendación

| ID | Hallazgo | Tipo | Evidencia |
|----|----------|------|-----------|
| H1 | Access solo en memoria; no en sessionStorage/localStorage | H | `fleet-management/.../auth.service.ts` |
| H2 | CSRF solo en `sessionStorage` (`konti.csrfToken`) | H | `auth-csrf.ts` |
| H3 | Cada boot HTTP ejecuta refresh | H | `app.config.ts` + `restoreSession` |
| H4 | Refresh rota y detecta reuso con `revokeFamily` | H | `refresh-session.use-case.ts` |
| H5 | 2 refresh concurrentes → familia revocada | R | `test/auth-sessions.int.spec.ts` |
| H6 | AuthGuard: 3 Prisma calls (taller) / 4 (SUPER_ADMIN+negocio); cache TTL default 0 | H | `access-session.service.ts`, `auth-rate-limit.config.ts` |
| H7 | Prisma: 1 cliente/app; Vercel `connection_limit=5`, prioriza `DATABASE_URL_POOLED` | H | `prisma.service.ts` |
| H8 | P2024 → 503 `DB_POOL_EXHAUSTED`; timeout de TX → 500 genérico | H | `http-exception.filter.ts` |
| H9 | Interceptor refresh **solo** reacciona a 401; 403/503/red de API no limpian sesión | H | `api-auth-refresh.interceptor.ts` |
| H10 | Si refresh falla tras 401 (cualquier error, incl. 503) → `clearSession` | H | mismo interceptor L62–65 |
| H11 | Cookies: HttpOnly refresh; CSRF legible; Path `/api/v1/auth`; SameSite None+Secure en Vercel; Domain no seteado | H | `auth-cookies.ts` |
| H12 | JWT access 15m, refresh 7d (defaults) | H | `jwt.config.ts` |
| H13 | Sin BroadcastChannel / Web Locks / timer proactivo / `expiresAt` de access en front | H | código front |
| H14 | `jwt.signAsync` del refresh nuevo ocurre **dentro** de `$transaction` | H | `refresh-session.use-case.ts` |
| P1 | Varios isolates Fluid × limit 5 pueden acercarse al techo Free (10 pooled) | P | docs Prisma + config; no medido aquí |
| Hip1 | Nueva pestaña sin CSRF en sessionStorage → refresh 403 → restore false → “deslogueado” en esa tab | Hip | `assertCsrfForCookieAuth` + CSRF solo en sessionStorage |

### Hipótesis de la auditoría previa: veredicto

| Hipótesis previa | Veredicto |
|------------------|-----------|
| 1. DB_POOL_EXHAUSTED / P2024 | **Comprobado** (código + logs previos) |
| 2. Errores TX al refresh | **Comprobado** como riesgo (JWT en TX + 500 sin mapear) |
| 3. Pérdida de sesión “espontánea” | **Parcial:** explicable por H5 + H10 + Hip1, no por caducidad mágica |
| 4. F5 → refresh | **Comprobado** |
| 5. Refresh con rotación | **Comprobado** (intencional D4/docs) |
| 6. Dos tabs refresh simultáneo | **Comprobado** (test) |
| 7. Reuso → revokeFamily | **Comprobado** |
| 8. AuthGuard 3–4 queries | **Comprobado** |
| 9. Interceptor cierra ante 503/500/red | **Incorrecto como está formulado**; correcto solo vía 401→refresh falla |
| 10. BroadcastChannel/Locks/cache/sessionStorage access | **Propuestas**, no implementadas (salvo cache existente OFF) |

---

## 4. Auditoría de seguridad

### Controles presentes (adecuados para KONTI hoy)

- Refresh **HttpOnly** + Path acotado a `/api/v1/auth`.
- CSRF double-submit en refresh/logout con cookie.
- Access Bearer de corta duración (15m).
- Rotación + reuse detection (anti-robo de refresh).
- Logout revoca familia.
- CORS `credentials: true` + SameSite=None en Vercel (necesario cross-site).
- Autorización en backend (AuthGuard + permisos); tenant vía claims + revalidación.

### Cookies (detalle)

| Flag | Valor |
|------|--------|
| HttpOnly | `konti_refresh`: sí · `XSRF-TOKEN`: no |
| Path | `/api/v1/auth` |
| SameSite | `lax` local · `none` si `VERCEL` |
| Secure | `true` si production o Vercel |
| Domain | no seteado |

Fuente: `src/modules/identity/presentation/auth-cookies.ts`.

### Respuestas

1. **¿Suficientemente segura para KONTI ahora?** Sí, como base. Es SaaS taller/plataforma, no banca; D4/D5 son un buen piso.
2. **Imprescindibles desde el inicio:** HttpOnly refresh, CSRF en cookie-auth, access corto, authz en backend, multi-tenant en guard, HTTPS/Secure en prod, no meter refresh en `localStorage`.
3. **Opcionales ahora:** cache AuthGuard, coordinación multi-tab avanzada, ventana de gracia de refresh, Redis, endpoint extra de restore.
4. **Riesgo crítico no posponible:** tratar fallos transitorios del refresh (pool/red) como logout (H10) degrada UX y empuja a re-logins que **aumentan** presión DB. Corregir clasificación. Mantener rotación; no “apagar” reuse detection.
5. **¿Complejidad innecesaria en nombre de seguridad?** La rotación en sí **no** es innecesaria. Lo innecesario es **obligar rotación en cada F5** (H3), que multiplica carreras (H5) sin ganar seguridad proporcional.

### XSS

Access en memoria reduce ventana vs `localStorage`. CSRF en `sessionStorage` es robable con XSS en el origen del SPA: residual aceptable si se endurece XSS; no justifica Redis.

---

## 5. Auditoría de sesiones

### Ciclo

Login → Access Token → Refresh → Rotación → Expiración → Logout.

### A. Restauración F5

**¿Hace falta refresh en cada F5?**  
Con D5 actual (access solo memoria): **sí hace falta algún mecanismo** para recuperar access. Hoy ese mecanismo **es** refresh rotativo → efecto secundario malo.

| Alternativa | Seguridad | Complejidad | Multi-tab | UX F5 |
|-------------|-----------|-------------|-----------|-------|
| A1 Memoria + refresh cookie (actual) | Alta | Baja código / alta fricción ops | Mala (carreras) | Refresh siempre |
| A2 Access en `sessionStorage` + cookie refresh | Media-alta (XSS) | Baja | Mejor en misma tab; nueva tab sigue necesitando restore | F5 sin HTTP si access vivo |
| A3 Endpoint restore **sin rotar** (valida cookie, emite access) | Alta (mantiene rotación solo cuando toca) | Media (API+contrato) | Mejor si no rota | F5 sin rotar |
| A4 Access en `localStorage` | Peor XSS | Baja | Mejor | No recomendado |

**Decisión de etapa (recomendación):**

- **Corto plazo:** no rotar en restore — preferir **A3** si se toca API; **A2** si solo front.
- **No asumir** que sessionStorage es automáticamente mejor: A3 preserva mejor el modelo “access efímero”.

### B. Refresh token

- Rotación: **necesaria** como control anti-robo; bien alineada con D4.
- Implementación: sólida (claim atómico + revokeFamily); JWT **dentro** de TX es un olor de rendimiento, no de seguridad.
- Concurrente: el test documenta que el perdedor puede tumbar al ganador → **falso positivo de “robo”** en UX multi-tab / doble F5.
- Evitar falsos positivos **sin** debilitar seguridad: no llamar rotación en cada boot; opcionalmente ventana de gracia **más adelante** (Nivel B).

### C. Multi-tab

| Escenario | Hoy |
|-----------|-----|
| 1 tab | OK si CSRF en sessionStorage |
| 2 tabs boot a la vez | Riesgo revokeFamily (R) |
| N tabs | Empeora probabilidad de carrera + presión pool |

¿Hace falta BroadcastChannel / Web Locks **ahora**?  
**No**, si se elimina el refresh-en-cada-F5. Coordinación multi-tab = Nivel B.

### D. Interceptor

| Status | Hoy | Debe |
|--------|-----|------|
| 401 API | Refresh + 1 retry | Igual |
| Refresh 401/403 | `clearSession` | Igual (sesión inválida) |
| Refresh 503/5xx/red | `clearSession` | **No** cerrar; fallar la acción / reintento acotado |
| 403/429/500/503 API | Propagar | Igual (sin refresh) |
| Ciclos | `X-Auth-Retry` evita loop | OK |

---

## 6. Auditoría de base de datos y connection pool

| Pregunta | Hallazgo |
|----------|----------|
| ¿Cuántos PrismaClient? | **1** por app Nest (`PrismaModule` global) |
| URL runtime | `DATABASE_URL_POOLED` preferida |
| Limit Vercel | `connection_limit=5`, `pool_timeout=20` |
| Plan Free pooled | **10** (docs Prisma; no re-verificado en consola en este pase) |
| AuthGuard | 3–4 llamadas Prisma/request (cache off) |
| Refresh TX | Retiene conexión mientras firma JWT |
| Isolates | Hipótesis: N isolates × 5 ≈ presión hacia techo 10 |

### Conteos AuthGuard (cache OFF)

| Caso | Llamadas Prisma Client |
|------|------------------------|
| Usuario taller | 3 (`findFirst` sesión + `user.findUnique` + `role.findMany`) |
| SUPER_ADMIN + negocio | 4 |
| SUPER_ADMIN plataforma | 3 |

**Hypothesis:** cada `include` anidado puede expandirse a varios SQL → más round-trips reales no instrumentados aquí.

### Diagnóstico combinado (no “solo pool chico”)

1. Exceso de trabajo auth por request (cache off).
2. Concurrencia de UI + refresh de boot.
3. TX de refresh más larga de lo necesario.
4. Techo Free bajo (contexto, no primera palanca).

**No** recomendar subir `connection_limit` ni plan **antes** de bajar consultas auth y frecuencia de refresh.

Modelo mental:

```text
N peticiones HTTP
  → 1 proceso Node / isolate
      → 1 PrismaClient (singleton)
          → pool de hasta 5 conexiones REUTILIZADAS
```

Las tabs **no** abren sockets a Postgres; solo HTTP. Singleton ≠ una sola conexión eterna; = un dueño del pool.

---

## 7. Análisis de concurrencia

```mermaid
sequenceDiagram
  participant T1 as Tab1
  participant T2 as Tab2
  participant API as RefreshAPI
  participant DB as Postgres
  T1->>API: refresh T0
  T2->>API: refresh T0
  API->>DB: claim T0 tab1
  API->>DB: create T1
  API->>DB: T0 already revoked tab2
  API->>DB: revokeFamily
  Note over T1,T2: Ambos pueden quedar sin familia válida
```

Concurrencia HTTP de negocio + AuthGuard sin cache: cada request “ocupa” el pool con varias queries auth antes de la de dominio.

UI ejemplo: dashboard con `forkJoin` de 5 repos → hasta 5 AuthGuard en paralelo ≈ llena `limit=5` antes de queries de negocio.

---

## 8. Evaluación de sobreingeniería

| # | Propuesta | Resuelve | Beneficio hoy | Complejidad | Riesgo seg. | ¿Ahora? | Clasificación |
|---|-----------|----------|---------------|-------------|-------------|---------|---------------|
| 1 | Access en sessionStorage | F5 sin refresh | Alto UX | Baja | XSS medium | Sí si no hay A3 | **RECOMENDADO AHORA** (o A3) |
| 2 | BroadcastChannel | Sync tabs | Bajo si no hay refresh en boot | Media | Bajo | No | **POSPONER** |
| 3 | Web Locks | Serializar refresh | Medio solo si sigue rotando en boot | Media | Bajo | No | **POSPONER** |
| 4 | Timer refresh 20m | Evitar 401 | Bajo; access 15m ya fuerza refresh al vencer | Media | Bajo | No | **POSPONER** (YAGNI) |
| 5 | Cache AuthGuard TTL>0 | Menos queries | **Alto** vs pool | Baja (ya existe) | Stale ≤TTL | Sí | **IMPRESCINDIBLE AHORA** (ops: TTL 5–15s) |
| 6 | Redis | Cache/distribución | Nulo en 1 región temprana | Alta | Ops | No | **DESCARTAR** ahora |
| 7 | Endpoint restore sin rotar | F5 limpio | Alto + limpio | Media | Bajo si authz OK | Preferible a largo | **RECOMENDADO AHORA** si se toca API; si no, A2 |
| 8 | Ventana gracia refresh | Anti false-positive | Medio | Media-alta | Debe cuidarse | No | **POSPONER** (Nivel B) |
| 9 | Subir connection_limit | Más slots | Falso alivio en Free | Baja | Agotar plan | No primero | **POSPONER** |
| 10 | Refactor auth completo | “Todo” | Bajo ROI | Muy alta | Regresiones | No | **DESCARTAR** |

---

## 9. Comparación de tres niveles de arquitectura

### NIVEL A — MVP seguro (hoy)

- Conservar D4: cookie HttpOnly + CSRF + rotación en refresh **real**.
- Dejar de rotar en cada F5 (sessionStorage access **o** restore sin rotar).
- Cache AuthGuard 5–15s (env ya existe).
- Interceptor: no `clearSession` si refresh falla por 503/red.
- JWT fuera de la TX de refresh (micro-mejora).
- Sin BroadcastChannel, sin Redis, sin timers.

**Evolucionar a B cuando:** ≥ varios usuarios concurrentes reales + P2024 residual + quejas multi-tab tras A.

### NIVEL B — SaaS en crecimiento

- Coordinación multi-tab (lock o channel) **si** aún hay carreras.
- Ventana de gracia de refresh / mejor UX concurrente.
- Posible upgrade plan DB (Starter) con evidencia.
- Agregar métricas de pool/latencia auth.

### NIVEL C — Escala

- Cache distribuido, límites por isolate, observabilidad fuerte, posiblemente auth edge.  
**No diseñar ni implementar ahora.**

| Nivel | Coste mantenimiento | Condición de salto |
|-------|---------------------|--------------------|
| A | Bajo | — |
| B | Medio | Evidencia post-A |
| C | Alto | Volumen / ops reales |

---

## 10. Arquitectura recomendada (KONTI hoy = Nivel A)

```mermaid
flowchart TD
  boot[F5 / boot] --> hasAccess{Access válido en memoria o sessionStorage?}
  hasAccess -->|sí| ready[Usar Bearer]
  hasAccess -->|no| soft[Restore: emitir access sin rotar O un refresh controlado]
  ready --> api[APIs]
  api -->|401 access vencido| rot[Refresh CON rotación]
  rot -->|401/403| login[Login]
  rot -->|503/red| keep[Mantener sesión / reintento]
  api --> guard[AuthGuard + cache 5-15s]
```

### Respuestas concretas

1. **Conservar:** D4 cookies+CSRF, rotación en refresh real, AuthGuard revalidando familia, Prisma singleton, access corto.
2. **Corregir ya:** refresh-en-cada-F5; clearSession tras refresh 503/red; activar cache sesión.
3. **Simplificar:** no añadir BroadcastChannel/Locks/timers/Redis.
4. **Eliminar (comportamiento):** restore = rotación obligatoria.
5. **Posponer:** gracia de refresh, upgrade DB, sync multi-tab, refactor total.
6. **Riesgos inaceptables:** refresh en `localStorage`; desactivar reuse detection sin mitigación; confiar solo en front para authz.
7. **Mínimo hoy:** Nivel A arriba.

---

## 11. Matriz de decisiones

| Problema | Evidencia | Solución recomendada | Prioridad | Complejidad |
|----------|-----------|----------------------|-----------|-------------|
| F5 siempre rota refresh | H3, H4 | Restore sin rotar (A3) o access en sessionStorage (A2) | P0 | Baja–Media |
| Multi-tab mata sesión | H5 | Consecuencia de P0; no Web Locks aún | P0 | — |
| 503 refresh → logout | H10 | Interceptor: no clearSession en 503/red | P0 | Baja |
| Pool exhaust con 1 tester | H6, H7, H8 | Cache AuthGuard TTL>0; menos refresh boot | P0 | Baja |
| JWT dentro de TX refresh | H14 | Firmar fuera de TX | P1 | Baja |
| TX timeout → 500 | H8 | Mapear a 503 pool | P2 | Baja |
| Pool Free pequeño | Docs proveedor | No subir plan hasta medir post-A | P2 | Ops |
| Multi-tab sync avanzada | H13 | Posponer | P3 | Media |

---

## 12. Plan incremental (sin implementar en esta auditoría)

### Lote 1 — Interceptor (front)

- **Objetivo:** no expulsar por errores transitorios de refresh.
- **Archivos:** `fleet-management/src/app/core/http/api-auth-refresh.interceptor.ts` (+ spec si existe).
- **Cambio:** tras fallar `refreshSession`, si status 503/0/5xx → no `clearSession`.
- **Dependencias:** ninguna.
- **Riesgos:** bajo.
- **Pruebas:** unit interceptor 401→refresh 503 no navega a login.
- **Criterios de aceptación:** Network 503 en refresh no borra señal de sesión.
- **Rollback:** revert commit.

### Lote 2 — Cache AuthGuard (ops + verify)

- **Objetivo:** 0 queries auth en hit.
- **Archivos:** env Vercel `AUTH_SESSION_CACHE_TTL_MS=15000`; ya `access-session.cache.ts`.
- **Dependencias:** Lote 1 opcional.
- **Riesgos:** permisos stale ≤15s (aceptable).
- **Pruebas:** traza/logs 2ª request misma familia sin `role.findMany` repetido.
- **AC:** cache hit sin queries de roles.
- **Rollback:** TTL=0.

### Lote 3 — Restore sin rotar en cada F5 (elegir una vía)

- **Vía A2 (solo front):** persistir access+expiry en sessionStorage; `restoreSession` hidrata sin HTTP si válido.
- **Vía A3 (API):** endpoint/flag restore que valida cookie y emite access **sin** rotar; rotación solo en refresh “normal”.
- **Archivos A2:** `auth.service.ts`, helper storage, D5 docs.
- **Archivos A3:** use case/controller, contrato front, D5 docs.
- **Dependencias:** Lote 1 recomendado.
- **Riesgos A2:** XSS; A3: contrato.
- **AC:** F5 con access vivo → 0 `POST /auth/refresh` **o** restore sin `revoke`/`replacedBy`.
- **Rollback:** revert + limpiar storage.

**No** mezclar A2+A3 en el mismo PR.

### Lote 4 — Micro backend pool hygiene

- JWT fuera de TX refresh; mapear timeout TX → 503.
- **AC:** tests; menos 500 opacos en logs.
- **Rollback:** revert.

---

## 13. Riesgos pendientes (no verificados del todo)

- Número exacto de isolates Fluid concurrentes en prod.
- Host real en runtime (`pooledEnvSet`) en el último deploy (código prioriza pooled; valor env no descifrado aquí).
- Si login deja familias previas activas (múltiples refresh válidos por usuario) — hecho colateral a vigilar, no bloqueante.
- Comportamiento exacto “nueva pestaña sin CSRF” en browser real (Hip1).
- SQL exacto tras `include` anidados (~6–9 round-trips) — hypothesis.

---

## 14. Decisiones que requieren aprobación

1. **¿A2 (sessionStorage access) o A3 (restore API sin rotar)?**  
   Recomendación: **A3** si pueden tocar API esta sprint; si no, **A2** temporal con enmienda D5.
2. **TTL cache AuthGuard:** ¿5s, 15s o 30s? Recomendación: **15s**.
3. **¿Enmendar D5 formalmente** en `DECISIONS.md`? Sí, tras elegir A2/A3.
4. **Upgrade Prisma Starter:** solo con evidencia post-Lotes 1–3.

---

## 15. Mapa de archivos clave

### Frontend (`fleet-management`)

| Archivo | Rol |
|---------|-----|
| `src/app/core/auth/auth.service.ts` | Sesión, `restoreSession`, `refreshSession`, `clearSession` |
| `src/app/core/auth/auth-csrf.ts` | CSRF en `sessionStorage` |
| `src/app/app.config.ts` | `provideAppInitializer` → restore |
| `src/app/core/http/api-auth.interceptor.ts` | Bearer + business |
| `src/app/core/http/api-auth-refresh.interceptor.ts` | 401 → refresh → clearSession |
| `src/app/core/http/api-csrf.interceptor.ts` | `X-XSRF-TOKEN` en refresh/logout |
| `src/app/core/http/api-credentials.interceptor.ts` | `withCredentials` |
| `src/app/core/guards/auth.guard.ts` | auth / guest / role |
| `src/environments/environment.ts` | `useHttpBackend` + API Vercel |

### Backend (`back-fleet-management`)

| Archivo | Rol |
|---------|-----|
| `src/modules/identity/presentation/auth.controller.ts` | login / refresh / logout |
| `src/modules/identity/presentation/auth-cookies.ts` | cookies + CSRF |
| `src/modules/identity/application/refresh-session.use-case.ts` | Rotación + reuse → revokeFamily |
| `src/modules/identity/application/logout.use-case.ts` | Revoca familia |
| `src/modules/identity/application/login.use-case.ts` | Login |
| `src/modules/identity/application/session.issuer.ts` | Emisión sesión / familyId |
| `src/shared/authorization/access-session.service.ts` | Revalidación por request |
| `src/shared/authorization/access-session.cache.ts` | Cache (off si TTL≤0) |
| `src/shared/authorization/auth.guard.ts` | Guard autenticado |
| `src/shared/authorization/permission-resolver.service.ts` | Roles/permisos BD |
| `src/shared/database/prisma.service.ts` | URL pooled + limit 5 |
| `src/shared/errors/http-exception.filter.ts` | P2024 → DB_POOL_EXHAUSTED |
| `src/shared/config/jwt.config.ts` | TTL access/refresh |
| `docs/authentication/DECISIONS.md` | D4 / D5 |
| `test/auth-sessions.int.spec.ts` | Concurrent refresh → revokeFamily |

---

## 16. Regla final aplicada

No se propone arquitectura más grande. Se propone **dejar de rotar en cada F5**, **no confundir pool con logout**, y **activar un cache que ya existe**. BroadcastChannel, Web Locks, Redis y refactor total **no** se necesitan en la etapa actual de KONTI.

Si una solución sencilla resuelve el problema de manera segura, elige la solución sencilla.  
Si un control es importante para la seguridad, no lo elimines por reducir complejidad.  
Si una mejora puede esperar sin riesgo significativo, pospónla.

**El resultado esperado no es una arquitectura más grande. Es una arquitectura mejor decidida.**

---

*Informe de auditoría de solo lectura. No incluye implementación. Esperar aprobación (A2 vs A3 + lotes) antes de modificar código.*
