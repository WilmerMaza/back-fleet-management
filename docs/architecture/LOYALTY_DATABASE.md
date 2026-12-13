# Loyalty — modelo de datos

Fuente: `prisma/schema.prisma` + migración `20260313010000_loyalty`.

## Tablas

| Tabla | Notas |
| --- | --- |
| `loyalty_programs` | Varios `ACTIVE` por `business_id` permitidos. `visits_required >= 1`. |
| `loyalty_program_pass_designs` | 1:1 con programa. Colores hex + URLs de assets. |
| `loyalty_reward_definitions` | Definición canónica de recompensa del programa. |
| `loyalty_enrollments` | Unique `(business_id, program_id, customer_id)`. FK compuesta a `customers`. |
| `loyalty_cards` | 1:1 enrollment. Contadores de ciclo / histórico. |
| `loyalty_visits` | Soft void. Unique idempotency `(business_id, idempotency_key)`. Unique `(business_id, card_id, cycle, visit_number)`. |
| `loyalty_rewards` | Unique `(business_id, card_id, cycle)`. |
| `wallet_passes` | Apple/Google. `authentication_token_hash`, `sync_status`. |
| `wallet_devices` | Push token cifrado (PassKit). |
| `wallet_registrations` | device↔pass. |

## No incluidos (deuda)

- `loyalty_outbox_events` (sync asíncrono)
- `branches` / sucursales

## Multitenancy

Todas las tablas llevan `business_id` + `UNIQUE (business_id, id)` y FKs compuestas a padres del mismo tenant.
