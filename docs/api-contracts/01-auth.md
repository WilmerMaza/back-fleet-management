# 01 — Auth / Users / Business

## Endpoints

### POST `/auth/login`

Body:

```json
{ "email": "admin@fleet.local", "password": "***", "businessId": "opcional si la identidad tiene un solo negocio" }
```

Response 200:

```json
{
  "accessToken": "...",
  "csrfToken": "...",
  "user": { "id": "...", "email": "...", "fullName": "...", "roleCodes": ["ADMIN"], "businessId": "..." },
  "business": { "id": "...", "name": "..." },
  "availableBusinesses": [{ "id": "...", "name": "..." }]
}
```

Cookies (D4):

- `konti_refresh` — HttpOnly, `Path=/api/v1/auth`, `SameSite=Lax`, `Secure` en producción.
- `XSRF-TOKEN` — legible por JS (mismo Path/SameSite); el SPA lo reenvía en `X-XSRF-TOKEN`.

El `refreshToken` **no** viaja en el JSON. El access sigue en body + `Authorization: Bearer`.

### POST `/auth/refresh`

- Preferido (SPA): cookie `konti_refresh` + header `X-XSRF-TOKEN` (debe coincidir con cookie `XSRF-TOKEN`). Body vacío.
- Fallback (tests/curl): `{ "refreshToken": "..." }` sin CSRF.

Respuesta: misma forma pública que login (access + `csrfToken`, sin refresh en JSON) y **rota** refresh + CSRF (one-time refresh; reuso → `revokeFamily`).

### POST `/auth/restore` (A3)

Bootstrap tras F5 / arranque del SPA: emite **access** sin rotar el refresh.

- Preferido (SPA): cookie `konti_refresh` + header `X-XSRF-TOKEN` (igual que refresh). Body vacío.
- Fallback (tests/curl): `{ "refreshToken": "..." }` sin CSRF.

Respuesta 200: misma forma pública (access + `csrfToken`, sin refresh en JSON).

Cookies:

- `konti_refresh` — **no se reescribe** (el valor en BD y en el navegador permanece).
- `XSRF-TOKEN` — **sí se rota**; el JSON incluye el nuevo `csrfToken` para `sessionStorage`.

Errores: 401 sesión inválida/revocada/expirada; 403 CSRF inválido (cookie auth).

### POST `/auth/logout`

Cookie o body como refresh; CSRF obligatorio si usa cookie. Revoca la familia y limpia cookies (204).

### POST `/auth/forgot-password`

Body: `{ "email": "..." }` → 202 Accepted (no revela existencia).

### GET `/businesses/{businessId}/users`

Lista miembros del negocio. Permiso: `users.read`.

### GET `/businesses/{businessId}/users/{userId}`

Detalle del miembro (sin contraseña). Permiso: `users.admin`.

### PATCH `/businesses/{businessId}/users/{userId}`

Actualizar roles / estado de membresía. No se puede dejar el negocio sin un `ADMIN` activo.

### GET `/businesses/{businessId}/users/invitations`

Invitaciones del negocio (`PENDING` | `ACCEPTED` | `EXPIRED` | `REVOKED`). Permiso: `users.read`.

### POST `/businesses/{businessId}/users/invitations`

Invitar miembro por correo (sin crear usuario hasta aceptar).

```json
{ "email": "ana@taller.com", "roleCode": "OPERATOR" }
```

Respuesta: `{ invitationId, email, roleCode, expiresAt, emailSent, emailDeliveryId }` (sin token).

### POST `/businesses/{businessId}/users/invitations/{invitationId}/resend`

Reenvía el correo de una invitación `PENDING`. Rota el token solo si el envío OK.

### POST `/businesses/{businessId}/users/invitations/{invitationId}/revoke`

Cancela una invitación `PENDING` para poder invitar de nuevo el mismo correo.

## Roles iniciales

`ADMIN | OPERATOR | TECHNICIAN | INVENTORY | FLEET_MANAGER | CUSTOMER`

## Reglas

- KONTI es multi-tenant: ver [00-multitenancy.md](./00-multitenancy.md).
- Un usuario puede pertenecer a uno o más negocios (`user_business_roles`). MVP1: un negocio activo por sesión.
- Varios negocios y login sin `businessId` → 409 `SELECT_BUSINESS`.
- CUSTOMER no accede al panel operación.
- `INACTIVE` en la identidad bloquea login. `INACTIVE` en la membresía oculta ese negocio.
- Soft-delete / status `INACTIVE` de membresía no borra al usuario en otros talleres.

## Criterios de aceptación

- Login inválido → 401.
- Token sin negocio → 403 en rutas tenant.
- ADMIN puede listar usuarios de su negocio solamente.
