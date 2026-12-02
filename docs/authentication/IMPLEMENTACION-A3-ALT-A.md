# Implementación — Alt A interceptor + A3 restore

**Rama:** `qa` · **Commits:** ninguno (por instrucción)  
**Base:** [VALIDACION-PENDIENTES-AUTH.md](./VALIDACION-PENDIENTES-AUTH.md), [PROPUESTA-A3-RESTORE-SIN-ROTACION.md](./PROPUESTA-A3-RESTORE-SIN-ROTACION.md)

## Estado final de lotes

| Lote | Estado |
| --- | --- |
| 1 Interceptor Alt A | **Hecho** |
| 2 Backend A3 restore | **Hecho** |
| 3 Frontend restore | **Hecho** |
| 4 Pruebas | **Hecho** (unit + int aisladas; suite HTTP auth-sessions sigue bloqueada por Express) |
| 5 Documentación | **Hecho** |

## Archivos modificados

### Frontend (`fleet-management`)

- `src/app/core/http/api-auth-refresh.interceptor.ts` — Alt A; exempt `/auth/restore`
- `src/app/core/http/api-auth-refresh.interceptor.spec.ts`
- `src/app/core/http/api-csrf.interceptor.ts` — CSRF en restore
- `src/app/core/auth/auth.service.ts` — `restore()` + dedupe `restoreInFlight`
- `src/app/data-access/repositories/auth.repository.ts` — `restore()`
- `src/app/data-access/http/auth-http.repository.ts`
- `src/app/data-access/mocks/auth-mock.repository.ts`

### Backend (`back-fleet-management`)

- `src/modules/identity/application/restore-session.use-case.ts` (**nuevo**)
- `src/modules/identity/application/restore-session.use-case.spec.ts` (**nuevo**)
- `src/modules/identity/presentation/auth.controller.ts` — `POST /auth/restore`
- `src/modules/identity/presentation/auth-cookies.ts` — `attachRestoredSessionCookies`
- `src/modules/identity/presentation/auth-cookies.spec.ts`
- `src/modules/identity/identity.module.ts`
- `test/restore-session.int.spec.ts` (**nuevo**)
- `docs/api-contracts/01-auth.md`
- Docs authentication (esta nota + updates)

## Cambios por lote

### Lote 1 — Interceptor

- `shouldClearSessionOnRefreshFailure` → solo **401**.
- **403** CSRF: propaga error, **no** `clearSession`.
- 503/5xx/red: sin cambio (ya sin clear).
- `/auth/restore` exento de reintento/ciclo.

### Lote 2 — Backend A3

- `RestoreSessionUseCase`: valida JWT + fila vigente; emite access con el **mismo** refresh; sin claim/create/`revokeFamily`.
- Controller: CSRF + rate limit refresh IP; `attachRestoredSessionCookies` (solo rota `XSRF-TOKEN` + JSON `csrfToken`).
- Refresh rotatorio intacto.

### Lote 3 — Frontend

- `authRepo.restore()` → `POST /auth/restore`.
- `restoreSession()` deduplicado (`shareReplay` + `restoreInFlight`).
- `setSession` sigue haciendo `persistCsrfToken`.
- Fallos de restore → `of(false)` (sin `clearSession`).

## Pruebas ejecutadas

| Suite | Resultado |
| --- | --- |
| Front `api-auth-refresh.interceptor.spec.ts` | **10/10 passed** |
| Back `restore-session.use-case.spec.ts` | **3/3** |
| Back `auth-cookies.spec.ts` | **6/6** |
| Back `refresh-session.use-case.spec.ts` | **3/3** |
| Back `http-exception.filter.spec.ts` | **6/6** |
| Int `restore-session.int.spec.ts` | **4/4 passed** |
| Int `refresh-session-concurrency.int.spec.ts` | **4/4 passed** |
| Int HTTP `auth-sessions.int.spec.ts` | **No ejecutada** (Express 4.22 / Nest `app.router`) |

## Diferencias respecto a la propuesta

1. Access JWT tras restore puede ser **byte-idéntico** al emitido en login si se firma en el mismo segundo (mismo payload); no es rotación de refresh. Test ajustado.
2. `attachRestoredSessionCookies` **no reescribe** `konti_refresh` (propuesta permitía no tocarla).
3. Suite “dos pestañas” / F5 E2E navegador: no automatizada aquí; cubierta por dedupe de `restoreInFlight` + int concurrente de use case + exempt interceptor.

## Riesgos residuales

| ID | Riesgo | Mitigación |
| --- | --- | --- |
| R3′ | Nueva pestaña sin `sessionStorage` CSRF → restore 403 (cookie cross-origin ilegible) | Aceptado multi-tab BASIC; misma pestaña F5 conserva sessionStorage |
| R5 | Refresh más “quieto” (menos rotación en boot) | Reuso sigue activo en `/auth/refresh` |
| R4 | Suite HTTP auth-sessions bloqueada | Int aisladas Postgres; documentado |
| — | 403 CSRF en refresh ya no hace logout; usuario puede ver errores API hasta rehidratar CSRF | Restore/login reemiten CSRF |

## Decisiones aplicadas (autorizadas)

- Alt A interceptor: **sí**
- A3 restore: **sí**
- Concurrencia use case Postgres: **validada**
- Commits: **no**
