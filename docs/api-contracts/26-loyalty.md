# 26 — Fidelización (loyalty)

Programa de visitas acumuladas por negocio. Reutiliza `customers`. Sin QR de identificación/visita/afiliación. QR solo para Add-to-Wallet (generado in-house).

Complementa: [02-customers](./02-customers.md), [00-multitenancy](./00-multitenancy.md).  
Diseño: [`docs/architecture/LOYALTY_AUDIT.md`](../architecture/LOYALTY_AUDIT.md).

## Reglas

- Tenant = `businessId` del path/contexto JWT.
- Varios programas `ACTIVE` por negocio permitidos.
- Afiliar no registra visita.
- Visita = operación explícita del empleado + `idempotencyKey`.
- Sin sucursales en MVP.
- Wallet opcional; sync síncrono post-commit (best-effort).
- No crear clientes desde loyalty.

## Permisos

| Código | Uso |
| --- | --- |
| `loyalty.read` | Consultar programas, afiliaciones, tarjeta, visitas, recompensas, sync |
| `loyalty.write` | CRUD programas/diseño, afiliar, registrar visita, emitir pase, retry sync |
| `loyalty.redeem` | Redimir recompensa |
| `loyalty.void_visit` | Anular visita |

ADMIN / OPERATOR: read+write+redeem+void (mapa `ROLE_PERMISSIONS`).

## Endpoints cabina

Base: `/businesses/{businessId}/loyalty`

### Programas

- `GET /programs?status=&search=` — listado
- `GET /programs/{programId}` — detalle (+ diseño)
- `POST /programs` — alta (`DRAFT`)
- `PATCH /programs/{programId}` — edición
- `POST /programs/{programId}/status` — `{ "status": "DRAFT"|"ACTIVE"|"PAUSED"|"ARCHIVED" }`
- `GET /programs/{programId}/pass-design`
- `PUT /programs/{programId}/pass-design` — diseño del pase (no modifica `stripUrl`)
- `PUT /programs/{programId}/pass-design/stamp-background` — multipart, campo `file` (PNG/JPG/WebP, ≤ 2 MB, ≥ 320 px por lado). Se recorta a 1032×812 (JPEG) y queda en `stripUrl`. Responde el diseño.
- `DELETE /programs/{programId}/pass-design/stamp-background` — quita la foto; el hero vuelve al color sólido. Responde el diseño.

El pase no muestra código: ni QR/código de barras (Apple y Google) ni `accountId` (Google). La cabina no escanea la tarjeta.

### Afiliación y tarjeta

- `POST /programs/{programId}/enrollments` — `{ "customerId": "uuid", "source"?: string }`
- `GET /customers/{customerId}/enrollments` — afiliaciones del cliente
- `GET /cards/{cardId}` — progreso
- `GET /cards/{cardId}/visits?page=&pageSize=`
- `GET /cards/{cardId}/rewards`

### Visitas

- `POST /cards/{cardId}/visits` — `{ "idempotencyKey": "string", "source"?: string, "occurredAt"?: ISO }`
- `POST /visits/{visitId}/void` — `{ "reason": "string" }`

### Recompensas

- `POST /rewards/{rewardId}/redeem` — `{ "notes"?: string }`

### Wallet / Add-to-Wallet (cabina)

- `GET /wallet/status` — `{ apple: boolean, google: boolean }`
- `POST /cards/{cardId}/wallet/apple` — emite/actualiza pase; `{ id, installUrl, ... }` (503 sin credenciales)
- `POST /cards/{cardId}/wallet/google` — LoyaltyClass/Object + JWT save link
- `GET /wallet-passes/{passId}/add-to-wallet-qr?format=png|svg` — QR in-house del `installUrl` Wallet
- `POST /wallet-passes/{passId}/sync` — reintento manual de sync
- `GET /wallet-passes/{passId}` — estado de sync

Legacy ficha web (no Add-to-Wallet): `GET /cards/{cardId}/registration` · `registration-qr` · `GET /public/loyalty/card?b=&c=&e=&s=`

## PassKit web service (Apple)

Auth = `Authorization: ApplePass <authenticationToken>` (no JWT cabina). Prefijo `/api/v1/wallet/apple/v1/...`.

- `GET /api/v1/wallet/apple/download/:serialNumber?t=` — descarga `.pkpass` (QR)
- Device registration / unregister
- Get serial numbers updated since
- Get latest pass
- Log endpoint (opcional)

## Bodies

### Program create / update

| Campo | Tipo | Notas |
| --- | --- | --- |
| `name` | string 1–120 | Obligatorio create |
| `description` | string? ≤500 | |
| `visitsRequired` | int ≥ 1 | Obligatorio create |
| `repeatable` | boolean | default true |
| `startsAt` | ISO? | |
| `endsAt` | ISO? | |
| `rewardTitle` | string 1–180 | Definición de recompensa |
| `rewardDescription` | string? ≤500 | |

### Pass design

| Campo | Tipo | Notas |
| --- | --- | --- |
| `backgroundColor` | string hex | p. ej. `#0F5B5B` |
| `foregroundColor` | string hex | check o contraste |
| `labelColor` | string hex | color del sello |
| `stampIcon` | `check` \| `oil_drop` | default `check`. Plantilla lubricantes: `oil_drop` |
| `logoUrl` | string? URL | MVP hasta attachments |
| `stripUrl` | string? URL | Solo lectura. Foto de fondo del hero de sellos (Google `heroImage`), bajo un velo del `backgroundColor` al 45 %. Se gestiona con `…/stamp-background` |
| `headerText` | string? ≤60 | |
| `secondaryText` | string? ≤120 | |
| `organizationName` | string? ≤60 | default nombre Business |
| `rewardDescriptionTemplate` | string? ≤180 | |

## Errores específicos

| Código | HTTP | Cuándo |
| --- | --- | --- |
| `LOYALTY_PROGRAM_NOT_FOUND` | 404 | |
| `LOYALTY_CARD_NOT_FOUND` | 404 | |
| `LOYALTY_ENROLLMENT_EXISTS` | 409 | Misma afiliación |
| `LOYALTY_CUSTOMER_NOT_FOUND` | 404 | Cliente ausente o otro tenant |
| `LOYALTY_PROGRAM_NOT_ACTIVE` | 409 | Visita/afiliación sobre programa no ACTIVE |
| `LOYALTY_VISIT_IDEMPOTENCY_CONFLICT` | 409 | Misma key, payload distinto |
| `LOYALTY_REWARD_NOT_AVAILABLE` | 409 | |
| `LOYALTY_REWARD_ALREADY_REDEEMED` | 409 | Incl. anulación bloqueada |
| `LOYALTY_VISIT_ALREADY_VOIDED` | 409 | |
| `LOYALTY_WALLET_NOT_CONFIGURED` | 503 | Credenciales ausentes |
| `LOYALTY_WALLET_SYNC_FAILED` | 502 | Fallo proveedor (si el endpoint exige sync) |

## Auditoría

Acciones mínimas: `LOYALTY_PROGRAM_*`, `LOYALTY_ENROLLED`, `LOYALTY_VISIT_RECORDED`, `LOYALTY_VISIT_VOIDED`, `LOYALTY_REWARD_ISSUED`, `LOYALTY_REWARD_REDEEMED`, `LOYALTY_WALLET_ISSUED`.
