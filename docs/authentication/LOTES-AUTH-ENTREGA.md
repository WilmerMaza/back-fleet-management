# Entrega — Lotes auth/rendimiento (rama `qa`)

## Resumen ejecutivo

Se estabilizó el camino actual sin nueva arquitectura: el interceptor ya no hace logout ante fallos transitorios de refresh; el cache AuthGuard queda en 15s vía env; A3 queda documentado sin código; `jwt.signAsync` sale de la TX de rotación; timeouts de inicio de TX Prisma se clasifican como 503.

## Matriz de hallazgos

| Hallazgo | Estado |
| --- | --- |
| Interceptor `clearSession` en cualquier fallo de refresh | **Corregido** (solo 401/403) |
| Cache AuthGuard TTL 0 | **Corregido** (`.env` / `.env.example` = 15000; TTL 0 sigue desactivando) |
| F5 rota refresh / riesgo concurrente | **Pospuesto** — propuesta A3 en `PROPUESTA-A3-RESTORE-SIN-ROTACION.md` |
| `jwt.signAsync` dentro de TX | **Corregido** (firma pre-TX + claim/create atómicos) |
| Timeout TX → 500 genérico | **Corregido** (`DB_UNAVAILABLE` 503) |
| P2024 → 503 | Ya existía; se mantiene |
| Int `auth-sessions` en este entorno | **Bloqueado** por Express 4.22.3 + Nest (`app.router` deprecated al `app.init`); no atribuible al diff de rotación. Evidencia L4 vía unitarios de orden de llamadas |

## Archivos modificados

### Frontend (`fleet-management`)

- `src/app/core/http/api-auth-refresh.interceptor.ts`
- `src/app/core/http/api-auth-refresh.interceptor.spec.ts` (nuevo)

### Backend (`back-fleet-management`)

- `.env.example`, `.env` (local, no secretos nuevos)
- `src/shared/authorization/access-session.cache.spec.ts` (nuevo)
- `docs/authentication/CACHE-AUTHGUARD-TTL.md` (nuevo)
- `docs/authentication/PROPUESTA-A3-RESTORE-SIN-ROTACION.md` (nuevo)
- `docs/authentication/ANALISIS-SESION-REFRESH.md` (TTL)
- `src/modules/identity/application/refresh-session.use-case.ts`
- `src/modules/identity/application/refresh-session.use-case.spec.ts` (nuevo)
- `src/shared/errors/http-exception.filter.ts`
- `src/shared/errors/http-exception.filter.spec.ts` (nuevo)
- `test/setup.ts` (EMAIL_PROVIDER/RESEND dummy para Vitest)

## Pruebas ejecutadas

| Suite | Resultado |
| --- | --- |
| Front `api-auth-refresh.interceptor.spec.ts` | **10/10 passed** |
| Back `access-session.cache.spec.ts` | **8/8 passed** |
| Back `http-exception.filter.spec.ts` | **6/6 passed** |
| Back `refresh-session.use-case.spec.ts` | **3/3 passed** |
| Back `test/auth-sessions.int.spec.ts` | **No ejecutables aquí** (`'app.router' is deprecated` en Express 4.22.3 / Nest 12.3.2) |

## Before / after

| Escenario | Antes | Después |
| --- | --- | --- |
| Refresh 503/5xx/red tras API 401 | `clearSession` → login | Propaga error; sesión local intacta |
| Refresh 401/403 | `clearSession` | Igual (correcto) |
| AuthGuard hot path | 3–4 Prisma/request | Cache 15s por `familyId:businessId` |
| Refresh TX | Firma JWT dentro de TX | Firma fuera; claim+create en TX |
| Timeout “Unable to start a transaction…” | 500 `INTERNAL_ERROR` | 503 `DB_UNAVAILABLE` |

## Riesgos abiertos

1. A3 no implementado: F5 sigue rotando; 2 tabs boot pueden `revokeFamily`.
2. Cache 15s: consistencia eventual de roles/permisos (documentada).
3. Int suite local rota por Express override 4.22.3 (ajeno a estos lotes).
4. JWT pre-firmado huérfano si falla la TX: no usable (sin fila); OK.

## Decisiones pendientes de aprobación

- **Implementar A3** según `PROPUESTA-A3-RESTORE-SIN-ROTACION.md`.
- Opcional fuera de alcance: bajar override Express a 4.21.x o subir Nest para recuperar int tests.
