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
- `PUT /programs/{programId}/pass-design` — diseño del pase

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

### Wallet / QR de registro (cabina)

- `GET /cards/{cardId}/registration` — `{ installUrl, expiresAt }` link firmado a `/portal/loyalty/card`
- `GET /cards/{cardId}/registration-qr?format=png|svg` — QR in-house (imagen) del mismo link
- `POST /cards/{cardId}/wallet/apple` — emite/actualiza pase Apple; respuesta incluye `installUrl` (requiere credenciales)
- `POST /cards/{cardId}/wallet/google` — emite LoyaltyObject + `installUrl` (requiere credenciales)
- `GET /wallet-passes/{passId}/add-to-wallet-qr?format=png|svg` — QR in-house del `installUrl` Wallet
- `POST /wallet-passes/{passId}/sync` — reintento manual de sync
- `GET /wallet-passes/{passId}` — estado de sync

### Público (sin JWT cabina)

- `GET /public/loyalty/card?b=&c=&e=&s=` — ficha digital vía firma del QR de registro

## PassKit web service (Apple)

Rutas oficiales (auth = `Authorization: ApplePass <authenticationToken>`, no JWT cabina). Prefijo documentado en implementación (p. ej. `/api/v1/wallet/apple/v1/...`).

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
| `foregroundColor` | string hex | |
| `labelColor` | string hex | |
| `logoUrl` | string? URL | MVP hasta attachments |
| `stripUrl` | string? URL | Apple strip |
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
