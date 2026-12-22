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
- `GET /programs/{programId}/pass-design` — **borrador** + estado de publicación
- `PUT /programs/{programId}/pass-design` — guarda el borrador (no modifica `stripUrl`). Sube `revision`. **No** toca las tarjetas emitidas.
- `PUT /programs/{programId}/pass-design/stamp-background` — multipart, campo `file` (PNG/JPG/WebP, ≤ 2 MB, ≥ 320 px por lado). Se recorta a 1032×812 (JPEG) y queda en el `stripUrl` del borrador. Sube `revision`. Responde el diseño.
- `DELETE /programs/{programId}/pass-design/stamp-background` — quita la foto del borrador. Sube `revision`. Responde el diseño.
- `POST /programs/{programId}/pass-design/preview` (`loyalty.read`) — `PassDesign` + `{ visitsInCycle, visitsRequired?, canvas: "googleHero"|"appleStrip", withBackground? }` → `image/svg+xml` con el mismo renderizador de Wallet. No guarda nada.

### Publicación del diseño

Borrador ≠ publicado. Wallet (emisión, sync tras visita, hero, `programLogo`) y la ficha pública leen **solo** la versión publicada. La primera emisión de un programa nunca publicado publica el borrador vigente.

- `GET /programs/{programId}/publication` — `{ revision, publishedRevision, publishedAt, hasUnpublishedChanges, activeEnrollments, activeCards, providers: [{ provider, total, synced, pending, failed, lastSyncedAt }], recentErrors: [{ passId, provider, syncError, updatedAt }] }`
- `POST /programs/{programId}/publication` — `{ "revision": int }`. 409 `LOYALTY_DESIGN_REVISION_CONFLICT` si el borrador cambió. En una TX copia el borrador a la versión publicada, marca los pases vigentes `PENDING` y audita `LOYALTY_PASS_DESIGN_PUBLISHED`; luego sincroniza ~8 s. Responde `{ affectedPasses, sync: { processed, synced, failed, remaining }, publication }`.
- `POST /programs/{programId}/publication/sync` — `{ "includeFailed"?: boolean }`. Continúa con los `PENDING` (el cliente repite mientras `remaining > 0`) o reintenta también los `FAILED`.

Apple: el pase se regenera al descargarlo (PassKit web service), pero el **aviso push APNs está pendiente**: el iPhone lo muestra al actualizar el pase manualmente.

QR del pase (Apple y Google): codifica la **cédula / NIT normalizado** del cliente (solo letras y dígitos, mayúscula; persona → documento, empresa → NIT). El texto visible bajo el QR va enmascarado (`•••• 7890`). Sin documento no hay QR. `accountId` (Google) sigue vacío. Los pases ya emitidos reciben el QR en su próxima sincronización (visita o «Sincronizar» en Publicación).

### Afiliación y tarjeta

- `POST /programs/{programId}/enrollments` — `{ "customerId": "uuid", "source"?: string }`
- `GET /customers/{customerId}/enrollments` — afiliaciones del cliente
- `GET /cards?document=` — cabina: cédula / NIT escrito o leído del QR (1–40 caracteres; se normaliza igual que el QR, así `1.234.567-8` = `12345678`). Responde `{ data: [{ customer: { id, type, displayName, documentType, documentNumber, nit }, cards: [Card] }] }` con hasta 10 clientes y solo tarjetas `ACTIVE` (incluye `programStatus`; el cliente decide si el programa admite visitas). 400 si no queda ningún carácter útil. Permiso `loyalty.read`.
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
| `backgroundColor` | string hex | Fondo (Google `hexBackgroundColor`, Apple `backgroundColor`) |
| `foregroundColor` | string hex | Texto: valores Apple. Google decide su color de texto |
| `labelColor` | string? hex | Etiquetas Apple; default = `foregroundColor` |
| `stampColor` | string? hex | Sello completado; null = acento de la marca |
| `stampPendingColor` | string? hex | Sello pendiente; null = derivado del fondo |
| `stampIcon` | `circle` \| `drop` \| `star` \| `heart` \| `cup` \| `gift` | default `circle`. Se aceptan `check`→`circle` y `oil_drop`→`drop` |
| `logoUrl` | string? URL | Sin uso en Wallet: el logo sale siempre de la marca del negocio (`/settings/branding`) |
| `stripUrl` | string? URL | Solo lectura. Foto de fondo bajo los sellos (Google `heroImage`, Apple `strip`), con velo del `backgroundColor` al 45 %. Se gestiona con `…/stamp-background` |
| `revision` / `publishedRevision` / `publishedAt` / `hasUnpublishedChanges` | solo lectura | Estado borrador vs publicado |

Imágenes Wallet (generadas desde marca + diseño publicado):

| Proveedor | Recurso | Medida |
| --- | --- | --- |
| Google | `heroImage` (sellos) | 1032×812 PNG/JPEG, sin texto |
| Google | `programLogo` | 660×660 PNG, 15 % de margen (Google aplica máscara circular). `GET /public/loyalty/program-logo/{programId}?v=` |
| Apple | `icon` | 38 pt @1x/@2x/@3x (isotipo sobre el fondo; sin marca, el sello) |
| Apple | `logo` | hasta 160×50 pt; se omite si el negocio no tiene logo |
| Apple | `strip` (sellos) | 375×144 pt @1x/@2x/@3x; `primaryFields` vacío para no taparlo |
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
| `LOYALTY_DESIGN_REVISION_CONFLICT` | 409 | Publicar una revisión que ya no es la del borrador |

## Auditoría

Acciones mínimas: `LOYALTY_PROGRAM_*`, `LOYALTY_ENROLLED`, `LOYALTY_VISIT_RECORDED`, `LOYALTY_VISIT_VOIDED`, `LOYALTY_REWARD_ISSUED`, `LOYALTY_REWARD_REDEEMED`, `LOYALTY_WALLET_ISSUED`.
