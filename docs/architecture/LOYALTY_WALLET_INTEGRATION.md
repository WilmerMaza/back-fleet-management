# Loyalty — integración Wallet

## Estado

- Tablas `wallet_passes` / `wallet_devices` / `wallet_registrations` listas.
- Endpoints cabina cableados; emisión/sync → `LOYALTY_WALLET_NOT_CONFIGURED` sin credenciales/adapters.
- QR Add-to-Wallet: generador local (`qrcode`) sobre `installUrl` del pase.

## Variables (ver `.env.example`)

Apple: `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, certificados PEM, APNs.  
Google: `GOOGLE_WALLET_ISSUER_ID`, service account email + private key.

## Pendiente de implementación

1. Adapter Apple: firmar `.pkpass`, web services PassKit, APNs, sync post-visita.
2. Adapter Google: LoyaltyClass/Object, JWT save link, patch object.
3. Cifrado en reposo de push tokens.
4. (Deuda) Outbox/reintentos automáticos — hoy sync síncrono + retry manual.
