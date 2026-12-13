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

## Endpoints Apple (sin JWT cabina)

- `GET /api/v1/wallet/apple/download/:serialNumber?t=<authToken>`
- PassKit v1: register / unregister / list serials / get pass / log

## Pendiente (deuda)

1. APNs HTTP/2 completo tras visita
2. Outbox / reintentos automáticos
3. Assets de logo reales (hoy icon 1×1 en Apple)
4. Selector Apple+Google simultáneo en cabina (hoy prefer Google si ambos)
