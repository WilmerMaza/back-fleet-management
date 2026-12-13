# Loyalty — plan de implementación (estado)

## Hecho

1. Auditoría [`LOYALTY_AUDIT.md`](./LOYALTY_AUDIT.md)
2. Contrato [`26-loyalty.md`](../api-contracts/26-loyalty.md)
3. Permisos `loyalty.*` + seed + lock-order
4. Migración `20261213010000_loyalty`
5. Módulo Nest greenfield: programas, diseño, afiliación, visitas, anulación, redención
6. Generador QR Add-to-Wallet in-house (`qrcode`) + endpoint
7. Endpoints Wallet cabina (emisión/sync → 503 hasta adapters + credenciales)
8. Docs `LOYALTY_*` base
9. Tests: unit dominio/QR + integración HTTP `test/loyalty.int.spec.ts` (8/8)

## Pendiente (deuda fina)

1. APNs HTTP/2 completo
2. Outbox / reintentos automáticos
3. Logos reales en `.pkpass`
4. Selector dual Apple+Google en cabina

## Decisiones vigentes

- Sin sucursales
- Multi-programa ACTIVE
- Wallet sync síncrono (sin colas/outbox)
- QR solo Add-to-Wallet, generación local
