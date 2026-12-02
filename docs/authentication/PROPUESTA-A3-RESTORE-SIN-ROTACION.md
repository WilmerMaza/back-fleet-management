# Propuesta A3 — Restauración sin rotación del refresh (REVIEW)

**Estado:** **implementado en `qa`** (ver [IMPLEMENTACION-A3-ALT-A.md](./IMPLEMENTACION-A3-ALT-A.md)).  
**Alcance:** alternativa a que cada F5 / `restoreSession()` ejecute `POST /auth/refresh` con rotación one-time.

## 1. Problema actual

| Paso | Comportamiento |
| --- | --- |
| Front (antes) | `restoreSession()` → `authRepo.refresh()` (rotaba) |
| Front (ahora) | `restoreSession()` → `authRepo.restore()` → `POST /auth/restore` |
| Boot | `provideAppInitializer` → `restoreSession()` (dedupe `restoreInFlight`) |
| Back refresh | `POST /auth/refresh` → rotación one-time (sin cambio) |
| Back restore | `POST /auth/restore` → access sin rotar; CSRF reemitido |

Efectos:

1. Cada F5 escribe en BD y rota la cookie.
2. Dos restauraciones concurrentes (p. ej. dos pestañas al abrir) pueden disparar reuso → `revokeFamily` (demostrado en `test/auth-sessions.int.spec.ts`).
3. Multi-tab BASIC (sin BroadcastChannel / Web Locks) amplifica el riesgo mientras restore = refresh rotatorio.

La rotación en refresh “normal” (access expirado vía interceptor) **debe permanecer**.

## 2. Diseño propuesto

### 2.1 Contrato

Nuevo endpoint (preferido, explícito):

```http
POST /api/v1/auth/restore
Cookie: konti_refresh=...; XSRF-TOKEN=...
Header: X-XSRF-TOKEN: <mismo valor que cookie XSRF-TOKEN>
```

**Headers CSRF canónicos (código actual):**

| Pieza | Valor real |
| --- | --- |
| Cookie CSRF | `XSRF-TOKEN` (`CSRF_COOKIE`) |
| Header | `X-XSRF-TOKEN` / `x-xsrf-token` (`CSRF_HEADER`) |
| Validación | `assertCsrfForCookieAuth` — igualdad cookie ↔ header |

No usar el nombre genérico `X-CSRF-Token` (no es el contrato KONTI).

Respuesta: misma forma pública de sesión que refresh (`PublicSessionResponse`: access + user + business + **`csrfToken`**, sin `refreshToken` en JSON), **salvo** que la cookie HttpOnly de refresh **no se rota**.

Body vacío. Mismos requisitos CSRF que refresh cuando el token viene de cookie.

**Alternativa descartada:** query `?mode=restore` sobre `/auth/refresh`.

### 2.2 Use case nuevo: `RestoreSessionUseCase`

**No** reutilizar `RefreshSessionUseCase` con un flag. Sí reutilizar helpers de cookie/CSRF, `SessionIssuer.issueAccessOnly` y la misma fuente de proyección/usuario ACTIVE.

Flujo:

1. Verificar JWT refresh (firma, `type===refresh`, `sub`).
2. `findUnique` por `tokenHash`.
3. Rechazar si no existe, `revokedAt != null`, `expiresAt <= now`, o `userId !== sub`.
4. **No** claim, **no** create, **no** `revokeFamily` por “reuso”.
5. Comprobar usuario `ACTIVE` y coherencia de `activeBusinessId` / onboarding.
6. Emitir **solo access** (+ payload) con el mismo `familyId` / `sid` del refresh vigente.
7. Respuesta HTTP: access en JSON; cookie refresh **intacta**; ver §2.4 sobre CSRF.

### 2.3 Front y aislamiento del interceptor (anti-`clearSession`)

| Archivo | Cambio (tras aprobación) |
| --- | --- |
| `auth-http.repository.ts` | `restore()` → `POST /auth/restore` |
| `auth.service.ts` | `restoreSession()` llama `restore()`, no `refresh()` |
| `app.config.ts` | sin cambio de wiring |
| Interceptor refresh | **no** se usa en restore |

**Cómo evitar que el interceptor ejecute `clearSession` ante un 403 de restore:**

1. **Primario (suficiente):** `restoreSession()` ya usa `authRepo.restore()` / pipe propio con `catchError(() => of(false))` y **no** pasa por el path “API 401 → `refreshSession()` → clearSession”. El interceptor solo actúa cuando una petición de API de negocio recibe 401 y luego falla el refresh. Restore en boot **no** es ese flujo.
2. **Defensa en profundidad:** incluir `/auth/restore` en `isExemptAuthUrl` del interceptor (junto a login/google/refresh/logout), por si en el futuro alguien dispara restore desde un contexto con sesión parcial y un 401/403 accidental.
3. **CSRF en refresh rotatorio:** el interceptor usa `/auth/refresh`. **Alt A:** 403 CSRF **no** hace `clearSession` (solo 401).

El interceptor **nunca** llama `clearSession` solo porque falló restore en el initializer (`catchError → false`).

### 2.4 ¿Restore reemite CSRF en JSON?

**Decisión de diseño propuesta: sí.**

| Campo | Comportamiento |
| --- | --- |
| Cookie `konti_refresh` | **Sin rotación** (mismo valor) |
| Cookie `XSRF-TOKEN` | **Rotar** (nuevo valor, no HttpOnly) vía `Set-Cookie`, igual que `attachSessionCookies` |
| JSON `csrfToken` | **Sí**, nuevo valor para `persistCsrfToken` → `sessionStorage` |

**Por qué:**

- Tras F5, `sessionStorage` puede estar vacío o desfasado respecto a la cookie CSRF; sin rehidratación, el siguiente `/auth/refresh` del interceptor falla con **403** y hoy dispara `clearSession` (R1).
- Reemitir CSRF en restore alinea boot multi-pestaña BASIC con el patrón D4 ya usado en login/refresh (`csrfToken` en JSON porque el SPA cross-origin no puede leer la cookie del API de forma fiable en todos los despliegues).
- Rotar solo CSRF **no** es rotar el refresh: no hay claim one-time ni `revokeFamily`.

**Alternativa descartada:** no tocar CSRF en restore → obliga a otra estrategia de rehidratación y deja más expuesto R1 en el primer refresh post-F5.

### 2.5 Validaciones de seguridad (obligatorias)

| Control | Restore A3 | Refresh actual |
| --- | --- | --- |
| Cookie HttpOnly refresh | Sí (sin rotar) | Sí + rotación |
| CSRF double-submit (`X-XSRF-TOKEN`) | Sí | Sí |
| Reemisión `csrfToken` JSON | Sí (propuesto) | Sí |
| Firma / tipo refresh JWT | Sí | Sí |
| Hash en BD / familia vigente | Sí | Sí + rotación |
| Revocada / expirada | 401 | 401 |
| Usuario ACTIVE | Sí | Sí |
| Reuso → revokeFamily | N/A | Sí |
| Emisión access | Sí | Sí |

**No** A2 (access en `sessionStorage`). **No** debilitar CSRF. **No** guardar refresh en web storage.

## 3. Concurrencia de restauraciones

Varios `POST /auth/restore` concurrentes con el mismo refresh vigente: solo lecturas + emisión de access; **no** `revokeFamily` mutuo. AuthGuard sigue exigiendo familia activa.

El refresh rotatorio concurrente (interceptor) conserva el comportamiento actual de reuso.

## 4. Archivos afectados (si se aprueba)

**Backend:** `auth.controller.ts`, nuevo `restore-session.use-case.ts`, `identity.module.ts`, contrato API auth, tests.

**Frontend:** `auth-http.repository.ts`, interfaz/mock repo, `auth.service.ts` (`restoreSession`), `isExemptAuthUrl` (+`/auth/restore`), specs.

## 5. Comparación

| | Actual (restore = refresh) | A3 (restore sin rotación) |
| --- | --- | --- |
| F5 | Rota refresh + escribe BD | Solo access; refresh cookie estable; CSRF reemitido |
| 2 tabs boot | Riesgo revokeFamily | Lecturas concurrentes OK |
| Access expirado en app | Refresh con rotación | Igual (interceptor) |
| Robo de refresh | Rotación detecta reuso | Refresh más “quieto”; reuso sigue en **refresh** |
| Complejidad | Baja | Media |
| Rollback | — | Quitar ruta + volver restore→refresh |

## 6. Riesgos

1. **Ventana de robo:** atacante con cookie puede hacer restore (access) hasta refresh/logout/expiry. Mitigación: TTL access ~15m; rotación one-time sigue en refresh.
2. Duplicar proyección si no se reutiliza `issueAccessOnly`.
3. Desplegar front y back a la vez (clientes viejos que solo conocen refresh en boot).
4. Sin A3, Lotes 1–2 ya reducen logout por 503 y presión de pool; A3 ataca revoke por F5 concurrente.

## 7. Complejidad

**M** — 1 endpoint + 1 use case + contrato + tests + cable `restoreSession` + exempt URL. Sin Redis ni cambio de cookie policy del refresh.

## 8. Pruebas necesarias (tras aprobación)

- Restore OK con cookie + `X-XSRF-TOKEN` + JSON `csrfToken` nuevo.
- Restore 401: sin cookie, JWT inválido, revocado, expirado, usuario inactivo.
- Restore 403: CSRF inválido (mismo contrato que refresh).
- Dos restore concurrentes: ambos 200; una fila activa; sin `revokeFamily`.
- Tras restore, refresh rotatorio y reuso siguen correctos.
- Front F5: sesión restaurada; `sessionStorage` CSRF hidratado; interceptor no limpia por fallo de restore en boot.

## 9. Decisión

**Aprobada e implementada** en `qa` (Alt A + A3). Detalle de pruebas y riesgos: [IMPLEMENTACION-A3-ALT-A.md](./IMPLEMENTACION-A3-ALT-A.md).

**Fuera de alcance:** A2; BroadcastChannel / Web Locks; gracia multi-tab de refresh.
