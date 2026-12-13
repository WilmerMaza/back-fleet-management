# Loyalty — API (resumen)

Contrato canónico: [`docs/api-contracts/26-loyalty.md`](../api-contracts/26-loyalty.md).

Base cabina: `/api/v1/businesses/{businessId}/loyalty`

| Área | Rutas principales | Permiso |
| --- | --- | --- |
| Programas | `GET/POST /programs`, `PATCH …`, `POST …/status` | read / write |
| Diseño | `GET/PUT /programs/{id}/pass-design` | read / write |
| Afiliación | `POST /programs/{id}/enrollments`, `GET /customers/{id}/enrollments` | write / read |
| Tarjeta | `GET /cards/{id}` | read |
| Visitas | `POST /cards/{id}/visits`, `GET …/visits`, `POST /visits/{id}/void` | write / read / void_visit |
| Recompensas | `GET /cards/{id}/rewards`, `POST /rewards/{id}/redeem` | read / redeem |
| Wallet | `POST …/wallet/apple|google`, `GET wallet-passes/{id}`, `…/add-to-wallet-qr`, `…/sync` | write / read |

Emisión Wallet responde `503 LOYALTY_WALLET_NOT_CONFIGURED` hasta adapters + env.
