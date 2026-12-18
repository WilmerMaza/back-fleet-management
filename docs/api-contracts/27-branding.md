# 27 — Marca blanca (branding por negocio)

Estado: **implementado** (colores, nombre visible, logo e isotipo en Cloudflare R2).
Análisis: `fleet-management/docs/white-label/01-analisis-marca-blanca.md`.

## Modelo

Tabla `business_brandings` (1:1 con `businesses`). Sin fila ⇒ marca KONTI.

```json
{
  "displayName": "Lubricantes del Norte",
  "primaryColor": "#1D4ED8",
  "accentColor": "#FBBF24",
  "logoUrl": null,
  "symbolUrl": null,
  "isDefault": false,
  "updatedAt": "2026-12-18T05:00:00.000Z"
}
```

| Campo | Regla |
| --- | --- |
| `displayName` | Opcional, ≤ 60, espacios colapsados; vacío ⇒ `null` (UI usa `Business.name`) |
| `primaryColor` | `#RRGGBB` mayúsculas. Contraste ≥ 4,5:1 con texto blanco (botones) |
| `accentColor` | `#RRGGBB` mayúsculas. Contraste ≥ 4,5:1 con tinta `#0F172A` |
| `logoUrl` / `symbolUrl` | URL pública (R2) de un PNG generado por el API; se escriben con `…/branding/assets/:kind` |
| `isDefault` | `true` si el negocio no tiene marca propia (valores KONTI) |

Entrada acepta `#abc`, `abc`, minúsculas; se normaliza.

## Endpoints

Permiso: `settings.branding` (rol ADMIN). Tenant: `:businessId` = negocio activo del token.

- `GET /api/v1/businesses/{businessId}/branding` → vista anterior (KONTI si no hay fila).
- `PUT /api/v1/businesses/{businessId}/branding` → upsert. Body `{ displayName?, primaryColor, accentColor }`.
- `DELETE /api/v1/businesses/{businessId}/branding` → restaura KONTI (idempotente); borra también logo e isotipo de R2; responde la vista KONTI.
- `PUT /api/v1/businesses/{businessId}/branding/assets/{kind}` → `multipart/form-data`, campo `file`. `kind` = `logo` (horizontal, caja 640×160, sin agrandar) | `symbol` (cuadrado 256×256, fondo transparente; menú y favicon). Entrada PNG, JPG, WebP o SVG ≤ 512 KB, mínimo 32 px por lado. El API detecta el formato por contenido, rasteriza SVG (rechaza scripts, entidades y referencias externas) y guarda siempre PNG con clave única `businesses/{businessId}/branding/{kind}-{uuid}.png` (`Cache-Control` inmutable). Sin marca propia crea una con colores KONTI. El archivo anterior se borra. Responde la vista.
- `DELETE /api/v1/businesses/{businessId}/branding/assets/{kind}` → quita el archivo (idempotente); responde la vista.

Errores:

| Código | HTTP | Cuándo |
| --- | --- | --- |
| `BRANDING_INVALID` | 400 | hex inválido o `displayName` > 60 (`details.field`) |
| `BRANDING_LOW_CONTRAST` | 422 | `details.issues`: `PRIMARY_LOW_CONTRAST` / `ACCENT_LOW_CONTRAST` |
| `BRANDING_ASSET_INVALID` | 400 | `kind` inválido, sin archivo, formato no admitido, < 32 px, SVG con referencias externas |
| (multer) | 413 | archivo > 512 KB |
| `STORAGE_NOT_CONFIGURED` | 503 | faltan variables `R2_*` en el entorno |

## Sesión

- Cabina (`/auth/login`, `/google`, `/refresh`, `/restore`, `/switch-business`, `/auth/me`): `business.branding` con la vista anterior.
- Portal (`POST /portal/session`, `/portal/session/select`): `branding` en la raíz de la respuesta.

## Auditoría

Misma TX: `BUSINESS_BRANDING_UPDATED` (metadata: valores guardados), `BUSINESS_BRANDING_ASSET_UPDATED` (metadata: `kind`, `url`) y `BUSINESS_BRANDING_RESET`. `entityType = business_branding`, `entityId = businessId`.

## Almacenamiento

`FileStoragePort` (`src/shared/storage`) con adaptador Cloudflare R2 (cliente S3). Variables: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL` (dominio público del bucket, https). Borrar archivos es best-effort: si R2 falla tras confirmar la base de datos queda un objeto huérfano y se registra un warning.

## Fuera de alcance

Marca antes del login, dominio propio, correos/PDF/Wallet con logo, sidebar oscuro y colores semánticos (fijos).
