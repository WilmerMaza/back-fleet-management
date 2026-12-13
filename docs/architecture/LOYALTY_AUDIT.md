# Auditoría técnica — Módulo de fidelización (KONTI)

**Fecha:** 2026-03-13  
**Repo:** `back-fleet-management`  
**Estado:** Auditoría aprobada; implementación en curso.  
**Alcance:** Backend NestJS. Front Angular fuera de esta entrega hasta contrato HTTP estable.

---

## 1. Arquitectura actual encontrada

| Tema | Hallazgo |
| --- | --- |
| Runtime | Node.js 22+ LTS (documentado; sin `engines`/`nvmrc` en repo) |
| Framework | NestJS 12, ESM (`"type": "module"`) |
| ORM | Prisma 6 → PostgreSQL 16 |
| Capas | Modular monolith. Greenfield: Presentation → Application → Domain; Infrastructure implementa ports |
| Auth | JWT access + refresh rotativo; `AuthGuard` + revalidación SEC-02/03 |
| Authz | `@RequirePermission` + `PermissionResolverService` |
| Tenant | `Business`; fuente de verdad = `activeBusinessId` del JWT |
| Errores | `AppError` + `HttpExceptionFilter` |
| Validación | `ValidationPipe` (whitelist, forbidNonWhitelisted) |
| Logs | `AppLogger` (no Pino) |
| Async | **No hay** colas, BullMQ, Redis, outbox ni cron Nest |
| Email | Síncrono post-commit (`EmailDelivery` PENDING→SENT/FAILED) |
| Tests | Vitest unit + `test:int` (Testcontainers) |
| Migraciones | `prisma/migrations/` + constraints SQL en `docs/db-constraints.md` |

Referencias: `.cursor/rules/backend-architecture.mdc`, `docs/architecture/backend-architecture-standard.md`, `docs/INDEX.md`.

---

## 2. Modelos y tablas existentes (relevantes)

- **Tenant:** `businesses` (`Business`)
- **Cliente (reutilizar):** `customers` — UUID PK; `businessId`; unicidad PERSON `(business_id, document_type, document_number)`; COMPANY `(business_id, nit)` (índices parciales SQL); `@@unique([businessId, id])` para FK H-07
- **Operador:** `users` + `user_business_roles` (`UserBusinessMembership`)
- **Auditoría:** `audit_logs` vía `AuditService.record(..., tx)`
- **Sucursal / Branch:** **no existe**
- **Loyalty / Wallet / points / rewards / visitas de fidelización:** **no existen**

---

## 3. Relaciones relevantes

```text
Business 1—* Customer
Business 1—* UserBusinessMembership *—1 User
Customer 1—* Vehicle | Fleet | ServiceOrder
```

Fidelización ancla en `(businessId, customerId)` compuesto → `customers(business_id, id)`.

---

## 4. Mecanismos multitenant

1. `AuthGuard` verifica JWT cabina (rechaza `typ=portal`).
2. `activeBusinessId` ∈ `businessIds`; header `X-Business-Id` y path `:businessId` deben coincidir (no seleccionan tenant).
3. Use cases filtran `where: { id, businessId }`.
4. FK compuestas H-07 en entidades operativas nuevas.
5. **Sin `APP_GUARD` global:** todo controller loyalty debe declarar `@UseGuards(AuthGuard)`.

---

## 5. Infraestructura reutilizable

| Pieza | Uso en loyalty |
| --- | --- |
| Greenfield `service-orders` / `suppliers` | Capas, ports, UoW |
| `AuditService.record` | Misma TX en mutaciones |
| `operationKey` (inventario) | Patrón de idempotencia de visitas |
| `FOR UPDATE` + `docs/lock-order.md` | Concurrencia sobre tarjeta |
| `AppLogger` / `AppError` / `ValidationPipe` | Observabilidad y borde HTTP |
| Patrón email best-effort | Sync Wallet síncrono post-commit |

**No reutilizar:** descuentos comerciales / ventas mock; portal cliente (contrato 13) como canal de visitas.

---

## 6. Componentes a reutilizar vs crear

### Reutilizar

- Tabla `customers` (sin duplicar PII)
- Auth/tenant/permisos compartidos
- Presenters/`presentPage`, filtros HTTP

### Crear

- Módulo Nest `src/modules/loyalty/` (greenfield)
- Tablas loyalty + wallet
- Contrato `docs/api-contracts/26-loyalty.md`
- Permisos `loyalty.*`
- Adaptadores Apple PassKit y Google Wallet
- Generación QR Add-to-Wallet **in-house**
- Docs `docs/architecture/LOYALTY_*.md`

### No crear (fase actual)

- Sucursales (`Branch`)
- Colas / Redis / BullMQ / outbox
- Portal público, OTP, QR de identificación/visita/afiliación
- Tabla paralela de clientes

---

## 7. Riesgos encontrados

| Riesgo | Mitigación |
| --- | --- |
| Controller sin AuthGuard | Checklist + tests 401 |
| IDOR por omitir `businessId` en query | Tests int cross-tenant + FK H-07 |
| Sync Wallet alarga el request | Timeout corto; visita ya committed |
| Sin reintentos automáticos | Endpoint retry + `syncStatus=FAILED`; deuda outbox |
| Credenciales Wallet ausentes en DEV | Adapters fallan limpio; doubles en tests |
| Anular visita con reward redimida | `CONFLICT` explícito |
| Confundir QR Add-to-Wallet con QR de visita | Contrato y docs; sin endpoint de scan |
| PII en logs | No loguear documento/email completos |

---

## 8. Decisiones técnicas recomendadas (aprobadas)

1. **Sin sucursales** — visitas a nivel `Business`.
2. **Multi-programa ACTIVE** — varios programas activos por tenant (p. ej. por producto); el empleado elige el programa.
3. **Wallet sync síncrono** — post-commit best-effort; sin colas/outbox ahora.
4. **QR solo Add-to-Wallet** — generado in-house (PNG/SVG del `installUrl`); nunca para visitas/ID.
5. **Diseño de pase por programa** — config estructurada (colores, logo, textos); mapeo en adapters.
6. **Afiliar ≠ visita** — afiliación no suma visita.
7. **Cliente existente** — búsqueda por documento vía módulo customers; loyalty no crea clientes.
8. **Greenfield** — Prisma solo en Infrastructure; Domain sin `@prisma/client`.

---

## 9. Arquitectura propuesta

```text
src/modules/loyalty/
  presentation/     # cabina + PassKit web service
  application/      # use cases + ports
  domain/           # ciclo, recompensa, anulación, diseño
  infrastructure/
    persistence/
    wallet/         # apple + google adapters
    qr/             # generador local
```

Dominio no importa PassKit/Google. Sync post-commit vía puertos.

---

## 10. Diagrama de entidades

```mermaid
erDiagram
  Business ||--o{ LoyaltyProgram : has
  Business ||--o{ Customer : has
  LoyaltyProgram ||--o| LoyaltyProgramPassDesign : styles
  LoyaltyProgram ||--o{ LoyaltyEnrollment : enrolls
  Customer ||--o{ LoyaltyEnrollment : joins
  LoyaltyEnrollment ||--|| LoyaltyCard : tracks
  LoyaltyCard ||--o{ LoyaltyVisit : accumulates
  LoyaltyCard ||--o{ LoyaltyReward : earns
  LoyaltyProgram ||--o{ LoyaltyRewardDefinition : defines
  LoyaltyCard ||--o{ WalletPass : optional
  WalletPass ||--o{ WalletRegistration : devices
  WalletDevice ||--o{ WalletRegistration : registers
```

---

## 11. Flujo registro de visitas

```mermaid
sequenceDiagram
  participant Emp as Empleado
  participant API as LoyaltyAPI
  participant DB as PostgreSQL
  participant W as WalletAdapters
  Emp->>API: Buscar customer por documento
  Emp->>API: POST visit + idempotencyKey
  API->>DB: TX FOR UPDATE card
  API->>DB: Insert visit ACTIVE
  API->>DB: Increment visitsInCycle
  alt ciclo completo
    API->>DB: Create reward + next cycle
  end
  API->>DB: Audit + commit
  API->>W: Sync si hay pass
  W-->>API: OK o FAILED
  API-->>Emp: 201 visita + progreso
```

---

## 12. Diagrama sincronización Wallet (síncrona)

```mermaid
sequenceDiagram
  participant UC as RecordVisitUC
  participant DB as DB
  participant A as AppleAdapter
  participant G as GoogleAdapter
  UC->>DB: Commit progreso
  alt pass Apple
    UC->>A: Update + APNs
    UC->>DB: syncStatus
  end
  alt pass Google
    UC->>G: Patch LoyaltyObject
    UC->>DB: syncStatus
  end
```

Add-to-Wallet QR (in-house): empleado pide emisión → API devuelve `installUrl` + imagen QR local → cliente escanea una vez.

---

## 13. Plan de implementación por etapas

1. Este documento + contratos/docs base  
2. Permisos + contrato HTTP  
3. Migración Prisma  
4. Dominio/API core (sin Wallet) + tests  
5. Diseño de pase  
6. Apple PassKit  
7. Google Wallet  
8. QR Add-to-Wallet  
9. Docs finales + validación  

---

## 14. Archivos existentes a modificar

- `prisma/schema.prisma`
- `src/app.module.ts`
- `src/shared/authorization/permissions.ts`
- `prisma/seed.ts`
- `src/shared/common/app-error.ts`
- `docs/INDEX.md`, `docs/lock-order.md`, `docs/api-contracts/README.md`
- `.env.example`
- Posiblemente `docs/db-constraints.md`

## 15. Archivos nuevos

- `prisma/migrations/..._loyalty/`
- `src/modules/loyalty/**`
- `docs/api-contracts/26-loyalty.md`
- `docs/architecture/LOYALTY_ARCHITECTURE.md`
- `docs/architecture/LOYALTY_DATABASE.md`
- `docs/architecture/LOYALTY_API.md`
- `docs/architecture/LOYALTY_WALLET_INTEGRATION.md`
- `docs/architecture/LOYALTY_IMPLEMENTATION_PLAN.md`

---

## 16. Deuda explícita

- Outbox + worker para sync Wallet (reintentos automáticos)
- Modelo `Branch` / sucursales
- Módulo attachments para assets de logo del pase
- UI Angular del módulo
- Editor visual WYSIWYG de pases
