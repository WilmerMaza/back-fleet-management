# Loyalty — arquitectura

Módulo greenfield Nest: `src/modules/loyalty/`.

```text
presentation/   → controllers cabina (+ wallet QR)
application/    → use cases + ports
domain/         → progreso de ciclo (puro)
infrastructure/ → Prisma UoW/repo, QR local, wallet env/adapters
```

- Tenant: `businessId` de JWT/path; FK H-07 a `customers`.
- Visitas: TX + `FOR UPDATE` en `loyalty_cards`; idempotency key.
- Wallet: opcional; sync síncrono post-commit (adapters pendientes).
- QR: solo Add-to-Wallet, librería local `qrcode`.

Ver auditoría: [`LOYALTY_AUDIT.md`](./LOYALTY_AUDIT.md). Contrato: [`26-loyalty.md`](../api-contracts/26-loyalty.md).
