# KONTI — Validación de pendientes Auth/Rendimiento

**Rama:** `qa`  
**Fase:** análisis, documentación y pruebas aisladas  
**Restricciones respetadas:** sin commits, sin cambio de dependencias, sin implementar A3, sin alterar el flujo productivo de autenticación, sin Redis / Web Locks / BroadcastChannel.

**Entrada:** [REVISION-CIERRE-LOTES-AUTH.md](./REVISION-CIERRE-LOTES-AUTH.md)

---

## Archivos inspeccionados

### Frontend

- `fleet-management/src/app/core/http/api-auth-refresh.interceptor.ts`
- `fleet-management/src/app/core/http/api-auth-refresh.interceptor.spec.ts`
- `fleet-management/src/app/core/http/api-csrf.interceptor.ts`
- `fleet-management/src/app/core/auth/auth-csrf.ts`
- `fleet-management/src/app/core/auth/auth.service.ts` (`restoreSession`, `refreshSession`, `clearSession`)
- `fleet-management/src/app/app.config.ts` (initializer `restoreSession`)

### Backend

- `src/modules/identity/presentation/auth-cookies.ts` (`assertCsrfForCookieAuth`, `CSRF_HEADER`, `attachSessionCookies`)
- `src/modules/identity/presentation/auth.controller.ts` (`POST /auth/refresh`)
- `src/modules/identity/application/refresh-session.use-case.ts`
- `src/modules/identity/application/session.issuer.ts`
- `src/shared/common/app-error.ts` (`forbidden` 403 / `unauthorized` 401)
- `docs/authentication/PROPUESTA-A3-RESTORE-SIN-ROTACION.md` (corregida en Lote A)

### Pruebas

- `test/refresh-session-concurrency.int.spec.ts` (**nuevo**, aislado sin HTTP Nest)
- `test/auth-sessions.int.spec.ts` (referencia; sigue bloqueado por Express/Nest harness)

---

## Hallazgos verificables

| ID | Hallazgo | Evidencia |
| --- | --- | --- |
| H1 | CSRF cookie auth → **403** `FORBIDDEN`, no 401 | `assertCsrfForCookieAuth` → `Errors.forbidden()` |
| H2 | Refresh inválido/revocado/expirado → **401** `UNAUTHORIZED` | `RefreshSessionUseCase` / `Errors.unauthorized()` |
| H3 | Interceptor limpia sesión en refresh **401 y 403** | `shouldClearSessionOnRefreshFailure` |
| H4 | CSRF del SPA vive en `sessionStorage`; header `X-XSRF-TOKEN` | `api-csrf.interceptor.ts`, `auth-csrf.ts` |
| H5 | Login/refresh ya reemiten `csrfToken` en JSON | `attachSessionCookies` |
| H6 | `restoreSession()` no usa el path clearSession del interceptor; ante error → `of(false)` | `auth.service.ts` |
| H7 | Firma JWT fuera de TX + claim/create atómicos: concurrencia y rollback verificados en Postgres | Suite aislada 4/4 (ver § Pruebas) |
| H8 | Suite HTTP `auth-sessions` sigue bloqueada por Express 4.22 `app.router` | Revisión de cierre; no reabierto aquí |

---

## Lote A — Propuesta A3 corregida

Documento actualizado: [PROPUESTA-A3-RESTORE-SIN-ROTACION.md](./PROPUESTA-A3-RESTORE-SIN-ROTACION.md).

### Correcciones aplicadas (solo doc)

1. **Header CSRF real:** `X-XSRF-TOKEN` / `x-xsrf-token` y cookie `XSRF-TOKEN` (ya no `X-CSRF-Token`).
2. **Interceptor vs restore:**
   - Primario: `restoreSession()` llama un `restore()` dedicado con `catchError → false`; no pasa por “API 401 → refresh → clearSession”.
   - Defensa: añadir `/auth/restore` a `isExemptAuthUrl` cuando se implemente.
3. **CSRF en restore:** **sí** reemitir — rotar cookie `XSRF-TOKEN` + JSON `csrfToken` para rehidratar `sessionStorage`; **no** rotar `konti_refresh`.

### Pendiente de aprobación

Implementar el endpoint / front **solo** tras OK explícito.

---

## Lote B — Análisis del 403 CSRF (sin cambio de código)

### Cómo distinguir CSRF de refresh inválido (hoy)

| Señal | Significado en `/auth/refresh` |
| --- | --- |
| **403** + código `FORBIDDEN` (tras cookie presente) | Fallo CSRF (`assertCsrfForCookieAuth`) |
| **401** + código `UNAUTHORIZED` | JWT inválido, hash ausente, revocado, expirado, reuso, usuario inconsistente |
| **503** / 5xx / red | Infra / transitorio (Lote 1: no `clearSession`) |

La distinción **ya existe en el contrato HTTP**. El interceptor actual **colapsa** 401 y 403 al mismo `clearSession`.

### ¿Recuperación segura de CSRF sin ciclo infinito?

**Sí, en principio**, porque:

1. El refresh HttpOnly puede seguir válido cuando solo falla el header CSRF.
2. El valor CSRF canónico está (o puede estar) en la cookie no-HttpOnly `XSRF-TOKEN` **y/o** se reemite en JSON tras login/refresh/restore.
3. Un único reintento de refresh ya está acotado por `X-Auth-Retry`; recuperar CSRF **antes** de reintentar no abre un ciclo si:
   - no se llama `clearSession`,
   - no se vuelve a intentar refresh más de una vez por petición,
   - y no se trata un 401 como “rehidratar CSRF”.

**Límite cross-origin:** el comentario D4 indica que el SPA a menudo **no** puede leer la cookie del API; por eso el JSON `csrfToken` es la fuente fiable. Sin un endpoint que reemita CSRF (login/refresh/A3 restore), la recuperación solo desde cookie puede fallar en Vercel cross-site.

### Qué debe conservar / cerrar sesión (recomendación)

| Respuesta refresh | Acción local recomendada | Razón |
| --- | --- | --- |
| 401 | **`clearSession`** | Credencial/familia inválida; sesión servidor muerta |
| 403 `FORBIDDEN` (CSRF) | **Conservar sesión local**; no logout | Cookie refresh puede ser válida; es desalineación de anti-CSRF |
| 503 / 5xx / red | Conservar (ya implementado) | Transitorio |
| 200 | Actualizar sesión + `persistCsrfToken` | Flujo feliz |

**No recomendado:** tratar 403 como 401 (estado actual) — provoca over-logout (R1).

**No recomendado sin cuidado:** ante 403, llamar otra vez a `/auth/refresh` en bucle “para conseguir CSRF” — riesgo de ciclo o de rotar/revocar.

### Alternativas (riesgos) y recomendación

| Alt | Descripción | Pros | Contras | Seguridad |
| --- | --- | --- | --- | --- |
| **A (mínima)** | En interceptor: `clearSession` solo si refresh **401**; en **403** propagar error sin limpiar | Diff mínimo; alinea contrato | Usuario ve error hasta que algo rehidrate CSRF (F5 restore/A3 o re-login) | No debilita CSRF ni reuse |
| **B** | 403 → intentar rehidratación CSRF desde `sessionStorage`/respuesta previa y **un** solo refresh retry dedicado | Mejor UX | Más lógica; fácil equivocarse con ciclos | OK si tope 1 retry total |
| **C** | Endpoint `GET/POST` “csrf challenge” sin rotar refresh | Recuperación explícita | Nuevo contrato; alcance mayor | OK si exige cookie + same-site rules |
| **D** | Status distinto para CSRF (p. ej. 419) | Semántica clara | Cambia contrato; clientes | OK pero más amplio |

**Recomendación:** **A (mínima)** + **A3 restore que reemite `csrfToken`** (ya en propuesta corregida).  
Es la combinación más simple: deja de destruir sesión por CSRF mal alineado, y el boot/restore vuelve a poblar `sessionStorage`. No toca detección de reuso ni validación CSRF en el servidor.

### Pruebas unitarias necesarias (cuando se apruebe el cambio funcional)

1. Refresh 401 → `clearSession` (regresión).
2. Refresh 403 → **no** `clearSession`; error propagado.
3. Refresh 503/red → no `clearSession` (ya existe).
4. Un solo reintento con `X-Auth-Retry` (ya existe).
5. Tras 403, no se encadena un segundo `refreshSession` automático.
6. (Si A3) restore 403 no pasa por clearSession; restore 200 persiste CSRF.

---

## Lote C — Diseño y ejecución de prueba de concurrencia

### Enfoque

| Pieza | Elección |
| --- | --- |
| Postgres | Testcontainers `postgres:16-alpine` (igual que otras int) |
| ORM | `PrismaService` + migrate/seed |
| Auth | `JwtService` + `SessionIssuer` + `RefreshSessionUseCase` **sin** Nest HTTP |
| Motivo | Evitar `app.init()` / Express 4.22 `app.router` |

**Archivo:** `test/refresh-session-concurrency.int.spec.ts`

### Casos cubiertos

1. Dos `execute` concurrentes del mismo refresh.
2. Reutilización de token ya rotado → familia revocada, AppError 401.
3. Fallo forzado de `create` tras claim (Proxy en `$transaction` **solo en test**) → rollback; token original sigue vigente.
4. Rotación fallida → no emisión de access (rechazo `UNAUTHORIZED`).

### Pruebas ejecutadas y resultados reales

```text
Comando:
EMAIL_PROVIDER=dev RESEND_API_KEY=re_test_vitest \
  npm run test:int -- test/refresh-session-concurrency.int.spec.ts

Resultado (2026-03-02, rama qa):
 ✓ test/refresh-session-concurrency.int.spec.ts (4 tests) 5003ms
 Test Files  1 passed (1)
      Tests  4 passed (4)
```

**Interpretación Lote 4:** la aprobación condicional por “falta de int de concurrencia” queda **satisfecha a nivel use case/Postgres**, sin cambiar dependencias ni el algoritmo de rotación. La suite HTTP completa (`auth-sessions.int.spec.ts`) sigue bloqueada por el harness Express/Nest (fuera de esta fase).

### Si no hubiera sido viable

Habría faltado solo un camino sin HTTP o un bump Express/Nest. La alternativa mínima aplicada es exactamente el harness aislado anterior.

---

## Riesgos pendientes

| ID | Riesgo | Estado |
| --- | --- | --- |
| R1 | Interceptor: 403 CSRF → `clearSession` | **Abierto** — recomendación Alt A; requiere aprobación para cambiar código |
| R2 | Cache 15s permisos stale | Aceptado (Lote 2) |
| R3 | F5 = refresh rotatorio / 2 tabs → revokeFamily | **Abierto** hasta implementar A3 |
| R4 | Suite HTTP auth-sessions no corre (Express 4.22) | Abierto; mitigado parcialmente por suite aislada |
| R5 | A3 amplía ventana de uso silencioso del refresh (sin rotar en cada F5) | Documentado en propuesta; trade-off conocido |

---

## Decisiones que requieren aprobación

1. **¿Aplicar Alt A del interceptor?** (`clearSession` solo en refresh 401; no en 403 CSRF).  
2. **¿Implementar A3** según propuesta **ya corregida** (header X-XSRF-TOKEN, exempt URL, reemitir CSRF JSON)?  
3. **¿Dar por cerrado Lote 4** con la evidencia de `refresh-session-concurrency.int.spec.ts`, o exigir además recuperar `auth-sessions` HTTP (implica tocar deps o harness Nest)?  
4. **¿Seguir sin commits** en `qa` hasta cerrar 1–2, o permitir commit documental + test aislado cuando se pida?

---

## Criterio de cierre de esta fase

| Entregable | Estado |
| --- | --- |
| A3 doc corregida | Hecho |
| Análisis 403 CSRF + recomendación | Hecho (sin código productivo) |
| Prueba concurrencia aislada + resultados | Hecho (4/4) |
| Este documento | Hecho |
| Implementación A3 / cambio interceptor | **No hecho** — espera aprobación |

**Actualización (implementación autorizada):** Alt A + A3 aplicados en `qa` sin commits. Ver [IMPLEMENTACION-A3-ALT-A.md](./IMPLEMENTACION-A3-ALT-A.md).

| Decisión | Estado |
| --- | --- |
| Alt A interceptor | **Implementado** |
| A3 restore | **Implementado** |
| Concurrencia use case | **Validada** (int aislada) |
| Suite HTTP auth-sessions | Sigue limitada por Express/Nest |

**Resumen ejecutivo (fase validación original):** pendientes documentados y concurrencia evidenciada; la implementación funcional posterior quedó registrada en `IMPLEMENTACION-A3-ALT-A.md`.
