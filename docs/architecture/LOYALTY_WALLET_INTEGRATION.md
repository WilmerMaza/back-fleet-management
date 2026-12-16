# Loyalty — integración Wallet

## Estado

- Tablas `wallet_passes` / `wallet_devices` / `wallet_registrations` listas.
- Emisión Apple (`.pkpass` + descarga + web services mínimos) y Google (LoyaltyClass/Object + JWT Save).
- QR Add-to-Wallet: generador local (`qrcode`) sobre `installUrl` del pase.
- Sync post-visita síncrono best-effort (`SyncWalletPassUseCase`).
- Cabina: `GET .../wallet/status` → emitir → `GET .../wallet-passes/{id}/add-to-wallet-qr`.

## Variables (ver `.env.example`)

| Variable | Uso |
| --- | --- |
| `APP_API_PUBLIC_URL` | Base pública del API (descarga Apple / webServiceURL). Ej. `https://back-fleet-management.vercel.app` |
| `APPLE_PASS_TYPE_ID` | Pass Type ID |
| `APPLE_TEAM_ID` | Team ID |
| `APPLE_PASS_CERT_PEM` | Certificado firmante (PEM; `\n` escapados OK en Vercel) |
| `APPLE_PASS_KEY_PEM` | Clave privada del cert |
| `APPLE_WWDR_CERT_PEM` | WWDR intermediate |
| `APPLE_APNS_KEY_P8` / `APPLE_APNS_KEY_ID` / `APPLE_APNS_TEAM_ID` | Push updates (opcional; sync registra intento) |
| `GOOGLE_WALLET_ISSUER_ID` | Issuer ID |
| `GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL` | SA email |
| `GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY` | SA private key PEM |
| `GOOGLE_WALLET_LOYALTY_CLASS_SUFFIX` | Sufijo de class id (default `konti_loyalty`) |

Sin Apple **y** sin Google → `LOYALTY_WALLET_NOT_CONFIGURED` (503). La UI de cabina no cae a la ficha web.

## Flujo Add-to-Wallet

1. Cabina: `POST .../cards/{cardId}/wallet/google|apple`
2. API persiste `wallet_passes` con `installUrl`
3. Cabina: `GET .../wallet-passes/{passId}/add-to-wallet-qr` → PNG
4. Cliente escanea → Google Save link o descarga `.pkpass` Apple

## Mapeo Google → UI Wallet (tarjeta de sellos)

Google Loyalty no tiene grid nativo de sellos. Se simulan en el Object:

| Campo Google | Origen KONTI | UI típica |
| --- | --- | --- |
| `LoyaltyClass.programName` | `passDesign.headerText` o nombre del programa | Título del pase |
| `LoyaltyClass.issuerName` | `passDesign.organizationName` o Business | Emisor |
| `LoyaltyClass.hexBackgroundColor` | `passDesign.backgroundColor` (default `#0F5B5B`) | Color de tarjeta |
| `LoyaltyClass.programLogo` | `passDesign.logoUrl` HTTPS o símbolo KONTI | Logo |
| `LoyaltyClass.accountNameLabel` / `accountIdLabel` | fijos `Cliente` / `Tarjeta` | Etiquetas |
| `LoyaltyObject.loyaltyPoints` | label `Sellos`, balance `N/M` | Contador principal |
| `LoyaltyObject.secondaryLoyaltyPoints` | label `Premio`, título o `Faltan N` | Contador secundario |
| `LoyaltyObject.textModulesData[stamps]` | `buildStampRow` (`● ● ○ ○…`) | Fila de sellos |
| `LoyaltyObject.barcode` | `null` en cada sync | Sin QR. El alta a Wallet sigue siendo el QR de cabina |

Tras cada visita, `SyncWalletPassUseCase` hace upsert del Object → al reabrir Wallet se ven los sellos actualizados. Si el pase ya estaba guardado antes de este mapeo, re-emitir (`POST .../wallet/google`) o registrar una visita / sync manual.

## Hero de sellos (prueba visual)

Google no pinta círculos. El backend genera un PNG 1032×812 (`loyalty-stamp-hero.ts` + Sharp) y lo publica en:

`GET /api/v1/public/loyalty/stamp-hero/{cardId}?v={hash}`

Esa URL va en `LoyaltyObject.heroImage`. El objeto pisa cualquier hero de la clase. La imagen sale debajo de los puntos, al abrir el pase, no en la lista compacta. 1–10 visitas: un sello por visita. Más de 10: barra y contador. El icono sale de `passDesign.stampIcon` (`check` o `oil_drop`). Colores: `passDesign.backgroundColor`, `labelColor` (sello) y `foregroundColor` (check). El query `v` cambia con el progreso, el color o el icono para evitar la caché de Wallet. Guardar el diseño refresca los pases activos del programa.

## Endpoints Apple (sin JWT cabina)

- `GET /api/v1/wallet/apple/download/:serialNumber?t=<authToken>`
- PassKit v1: register / unregister / list serials / get pass / log

## Pendiente (deuda)

1. APNs HTTP/2 completo tras visita
2. Outbox / reintentos automáticos
3. Assets de logo reales (hoy icon 1×1 en Apple)
4. Selector Apple+Google simultáneo en cabina (hoy prefer Google si ambos)
