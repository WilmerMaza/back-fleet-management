# KONTI — Revisión de cierre de lotes Auth/Rendimiento

**Rol:** arquitecto senior / revisor independiente  
**Alcance:** auditoría de calidad y seguridad de la entrega en rama `qa`  
**Restricción:** este documento es solo revisión. No implica cambios de código, commits ni actualización de dependencias.

**Veredicto global:** la entrega cumple el objetivo de estabilización mínima. Hay **un riesgo residual** en el tratamiento del **403 CSRF** del refresh, y un **bloqueo de entorno** que impide cerrar la evidencia de integración. El resto es sólido y proporcional.

---

## 1. Interceptor

**Archivos revisados**

- `fleet-management/src/app/core/http/api-auth-refresh.interceptor.ts`
- `fleet-management/src/app/core/http/api-auth-refresh.interceptor.spec.ts`
- Contrato CSRF back: `assertCsrfForCookieAuth` → `Errors.forbidden()` (403)

### Tabla de escenarios (comportamiento real)

| Escenario | clearSession | Refresh | Notas |
| --- | --- | --- | --- |
| API 401 + refresh OK + reintento | No | 1 vez | Header `X-Auth-Retry` en el clone |
| API 401 + refresh **401** | **Sí** | 1 | Credencial inválida / expirada / revocada — correcto |
| API 401 + refresh **403** | **Sí** | 1 | Contrato back: CSRF → `Errors.forbidden()` (403) |
| API 401 + refresh **503 / 500 / status 0** | **No** | 1 | Objetivo Lote 1 cumplido |
| API 401 + error no-HTTP en refresh | **No** | 1 | Cubierto por `shouldClearSessionOnRefreshFailure` |
| API **403 / 429 / 5xx** | No | No | No inicia refresh |
| URL `/auth/refresh` \| login \| logout \| google | No\* | No | Exentas (\*401 en refresh no limpia vía este path) |
| Request ya con `X-Auth-Retry` | No | No | Evita ciclo infinito |
| Sesión ausente / sin capacidad de refresh | **Sí** | No | Ante API 401 |

\* Tras refresh OK, si el **reintento** sigue en 401, el header de retry evita otro refresh **y tampoco** llama `clearSession`. La sesión local puede quedar “viva” con access nuevo pero API aún 401 — edge case menor / preexistente, no regresión del lote.

### Hallazgo — CSRF / 403

El backend, en cookie auth, responde **403** por fallo CSRF (`assertCsrfForCookieAuth`). El interceptor trata **todo 403 de refresh = destruir sesión**.

No distingue:

- CSRF ausente o desfasado en `sessionStorage` (potencialmente **recuperable**: el refresh HttpOnly puede seguir válido; el CSRF se rehidrata tras login/refresh exitoso), vs
- un rechazo authz genérico (poco habitual en `/auth/refresh`).

**Conclusión §1:** el lote cumple lo pedido para 503/5xx/red y un solo reintento. El criterio “no cerrar por CSRF recuperable” **no está del todo satisfecho**: hoy CSRF malo ⇒ logout. Es el principal riesgo residual del Lote 1; no es bypass de privilegios, es **sobre-logout**.

---

## 2. Cache AuthGuard

**Archivos revisados**

- `src/shared/authorization/access-session.cache.ts`
- `src/shared/authorization/access-session.service.ts`
- `src/shared/authorization/access-session.cache.spec.ts`
- Config: `AUTH_SESSION_CACHE_TTL_MS` (`.env` / `.env.example` = `15000`; helper default `0` si unset)
- Doc: `docs/authentication/CACHE-AUTHGUARD-TTL.md`

| Control | ¿OK? | Evidencia |
| --- | --- | --- |
| Aislamiento por familia | Sí | Clave `familyId:…` |
| Aislamiento por tenant | Sí | Segundo segmento `businessId` / `__platform__` |
| Aislamiento por usuario | Sí (defensa en profundidad) | Hit: `cached.userId !== payload.sub` → 401; miss: BD exige `userId` |
| Contaminación cross-tenant | No observada | Mismo `familyId`, distinto `businessId` → entradas distintas |
| Invalidación logout | Sí | `LogoutUseCase` → `invalidateFamily` post-commit |
| Expiración 15s | Sí (unit) | Fake timers + `setTtlMs(15000)` |
| TTL 0 | Sí | `get` / `set` no-op |
| Redis / segundo cache | No introducido | Cumple restricción |

### ¿Basta `familyId:businessId`?

**Sí, con el modelo actual.** `familyId` es UUID de una cadena de refresh de **un** `userId`. El `userId` no va en la clave, pero el check en hit + la fila activa en miss lo compensan. Incluir `userId` en la clave sería defensa extra innecesaria para este alcance.

**Riesgo aceptado (documentado):** hasta 15s de roles/permisos stale tras cambio en BD sin logout; por isolate (sin Redis). Coherente con la decisión aprobada.

**Gap de prueba:** no hay test de integración AuthGuard hit/miss con TTL de proceso; solo unit del `Map`. Suficiente para el alcance del lote.

---

## 3. Rotación y transacción

**Archivos revisados**

- `src/modules/identity/application/refresh-session.use-case.ts`
- `src/modules/identity/application/refresh-session.use-case.spec.ts`

| Invariante | Estado |
| --- | --- |
| `signAsync` antes de `$transaction` | Confirmado en código + unit de orden |
| Claim (`updateMany`) + `create` en la misma TX | Confirmado |
| JWT huérfano si falla TX | No usable (lookup por `tokenHash`) — seguro |
| Reuso / `revokedAt` → `revokeFamily` | Conservado (preview y TX) |
| Carrera claim `count !== 1` → `revokeFamily` | Conservado |
| Emisión access solo si `rotated.ok` | Confirmado |
| Revalidación preview vs fila en TX | `familyId` / `activeBusinessId` / `userId` |

### Concurrencia no cubierta por unitarios

Los unitarios **no** sustituyen:

1. Dos refresh concurrentes reales (Postgres) → un 200 / familia revocada (test int histórico).
2. Preview OK → otro request rota → TX ve `revokedAt` → `revokeFamily`.
3. Fallo de `create` tras `claim` (rollback atómico de ambos).
4. Firma pre-TX + cambio de `activeBusinessId` entre preview y TX (hoy falla el match y no emite — correcto, poco probable).

**Hallazgo menor:** cada refresh **exitoso** también hace `invalidateFamily` porque el resultado OK lleva `familyId`. Es benigno (fuerza miss de cache); no es bug.

**Atomicidad:** claim+create siguen atómicos. Mover la firma fuera **no** debilita la detección de reuso.

---

## 4. Clasificación de errores

**Archivos revisados**

- `src/shared/errors/http-exception.filter.ts`
- `src/shared/errors/http-exception.filter.spec.ts`

| Caso | Código HTTP | code | ¿Sobre-mapeo? |
| --- | --- | --- | --- |
| P2024 | 503 | `DB_POOL_EXHAUSTED` | No |
| Msg contiene `Unable to start a transaction in the given time` | 503 | `DB_UNAVAILABLE` | No (filtro por mensaje canónico) |
| P2002 u otros Prisma | 500 | `INTERNAL_ERROR` | Correcto — no todo Prisma → 503 |
| AppError / HttpException | intactos | — | OK |
| Details internos | `{}` | — | No se filtran stacks Prisma al cliente |

Clasificación **correcta y estrecha**. Impacto de producto menor frente a Lotes 1–2.

---

## 5. Suite de integración (`auth-sessions`)

| Ítem | Detalle |
| --- | --- |
| **Punto exacto** | `await app.init()` en `test/auth-sessions.int.spec.ts` (~L69) |
| **Error** | `'app.router' is deprecated! Please see the 3.x to 4.x migration guide…` |
| **Stack** | `ExpressAdapter.isMiddlewareApplied` → lee `app.router` → getter de Express lanza |
| **Dependencia** | `express@4.22.3` (override en `package.json`) + `@nestjs/platform-express@12.3.2` (`isMiddlewareApplied` aún usa `app.router`) |
| **¿App o tests?** | **Compatibilidad Nest↔Express en el harness**, no lógica de auth de la entrega |
| **Resend (ruido previo)** | Nest instancia `ResendEmailProvider` siempre; mitigado en `test/setup.ts` con key dummy — secundario frente a `app.router` |

### Alternativa mínima sin cambiar versiones (orientación; no aplicada)

1. Preferida para evidenciar Lote 4: int **sin** HTTP Nest — Testcontainers + Prisma + `RefreshSessionUseCase` inyectado a mano (cubre rotación/concurrencia).
2. O `createNestApplication({ bodyParser: false })` + parsers manuales (puede evitar el path que consulta `router`; hay que validarlo).
3. Bajar Express / subir Nest = cambio de deps → fuera del alcance de esta revisión.

Hasta recuperar esa suite, la concurrencia de refresh queda **parcialmente evidenciada** (unitarios + diseño), no cerrada en int.

---

## 6. Propuesta A3

**Documento leído:** `docs/authentication/PROPUESTA-A3-RESTORE-SIN-ROTACION.md`

| Dimensión | Evaluación |
| --- | --- |
| Cookie / CSRF / familia / usuario / access | Bien especificados; reutiliza helpers e `issueAccessOnly` |
| Concurrencia restore | Correcta (solo lecturas) |
| Reuso | Rotación normal intacta — bien |
| Robo de cookie | Riesgo real y honestamente documentado; access ~15m mitiga |
| Complejidad / archivos | Proporcional (M), rollback claro |
| Impacto flujo actual | Bajo si front migra `restoreSession` a la vez |

### Correcciones pedidas a la propuesta (no al código)

1. Header real es `X-XSRF-TOKEN` / `x-xsrf-token`, no `X-CSRF-Token` como figura en el ejemplo HTTP.
2. Explicitar que restore **no** debe pasar por el path del interceptor que hace `clearSession` en 403 (o alinear CSRF en boot).
3. Fijar si restore reemite CSRF en JSON para rehidratar `sessionStorage` (útil multi-tab BASIC).

### Recomendación A3

**Aprobar con cambios menores a la propuesta** (los 3 puntos de arriba). No rechazar: ataca el residual más importante que los lotes 1–2–4–5 **no** cierran (F5 / 2 tabs → rotación → `revokeFamily`).

---

## 7. Consolidado

### 7.1 Hallazgos confirmados

- Lote 1: no-logout en 503/5xx/red — **OK**.
- Lote 2: TTL 15s + aislamiento — **OK**.
- Lote 4: JWT fuera de TX sin credencial usable huérfana — **OK** a nivel diseño/unit.
- Lote 5: mapeo estrecho — **OK**.
- Lote 3: solo doc — **OK** (sin implementación indebida).

### 7.2 Riesgos de seguridad

| ID | Riesgo | Severidad |
| --- | --- | --- |
| R1 | Refresh **403 CSRF** ⇒ `clearSession` aunque la cookie refresh siga válida | Media (UX / disponibilidad de sesión; no privilege escalation) |
| R2 | Cache 15s permisos stale | Baja (aceptado) |
| R3 | Sin A3: F5 concurrente → `revokeFamily` | Media (ya auditado; pendiente decisión) |
| R4 | Int suite no corre → menor certeza empírica post-Lote 4 | Proceso / calidad |

### 7.3 Problemas de aislamiento

Sin contaminación user / familia / tenant detectada en el mecanismo actual. Clave `familyId:businessId` suficiente con check de `userId` en hit.

### 7.4 Pruebas que faltan

- Int `auth-sessions` (bloqueada por harness).
- Interceptor: política explícita CSRF 403 vs over-clear (si se decide cambiar).
- AuthGuard + cache con TTL de proceso (opcional).
- Concurrencia real post-mover `signAsync`.

### 7.5 Bloqueos del entorno

Express 4.22.3 `app.router` + Nest `isMiddlewareApplied` en `app.init()` del harness int.

### 7.6 Recomendación A3

**Aprobar con ajustes menores** a la propuesta; no implementar en esta revisión.

### 7.7 Matriz de aprobación final

| Lote | ¿Aprobar entrega? | Condición |
| --- | --- | --- |
| 1 Interceptor | **Aprobar con reserva** | Documentar R1; follow-up opcional: no `clearSession` en CSRF recuperable / rehidratar CSRF |
| 2 Cache | **Aprobar** | — |
| 3 A3 doc | **Aprobar** (como REVIEW) | Implementación sujeta a OK + correcciones de propuesta |
| 4 JWT/TX | **Aprobar condicional** | Recuperar evidencia int (alternativa sin bump de deps) antes de dar por cerrado el riesgo de concurrencia |
| 5 Errores DB | **Aprobar** | — |

---

## Cierre

La entrega es de **buena calidad y alcance controlado**. No hay fallo grave de aislamiento ni emisión de credenciales sin persistencia. Los únicos puntos que impiden un “aprobado limpio al 100 %” son **R1 (403 CSRF → logout)** y la **falta de int auth-sessions** por el harness Express/Nest — no por regresiones evidentes en el código de auth entregado.

**Relacionados**

- [LOTES-AUTH-ENTREGA.md](./LOTES-AUTH-ENTREGA.md)
- [PROPUESTA-A3-RESTORE-SIN-ROTACION.md](./PROPUESTA-A3-RESTORE-SIN-ROTACION.md)
- [CACHE-AUTHGUARD-TTL.md](./CACHE-AUTHGUARD-TTL.md)
- [AUDITORIA-ARQUITECTONICA-AUTH.md](./AUDITORIA-ARQUITECTONICA-AUTH.md)
