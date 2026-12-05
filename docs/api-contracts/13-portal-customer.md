# 13 — Portal cliente particular (placa + documento)

Consulta pública read-only. **Sin** cuenta de usuario cabina.

## Auth (bootstrap)

`POST /api/v1/portal/session`

```json
{ "plate": "ABC123", "documentNumber": "1234567890" }
```

- Normaliza placa (`ABC123`) y documento (mayúsculas, sin espacios/guiones).
- Busca vehículos `ACTIVE` cuya placa coincida **y** el `Customer` del mismo tenant tenga `documentNumber` o `nit` equivalente (persona o empresa).
- **0 matches** → `404` `PORTAL_LOOKUP_FAILED` (mensaje genérico; no enumerar).
- **1 match** → emite JWT portal.
- **N matches** → `200` con `matches` (elegir taller) y **sin** token; completar con `POST /portal/session/select`.

Respuesta sesión (1 match):

```json
{
  "accessToken": "<jwt>",
  "expiresIn": 3600,
  "vehicle": {
    "id": "...",
    "businessId": "...",
    "businessName": "Taller KONTI",
    "plate": "ABC123",
    "brand": "Toyota",
    "line": "Corolla"
  }
}
```

Respuesta N matches:

```json
{
  "matches": [
    {
      "businessId": "...",
      "businessName": "Taller KONTI",
      "vehicleId": "...",
      "plate": "ABC123",
      "brand": "Toyota",
      "line": "Corolla"
    }
  ]
}
```

`POST /api/v1/portal/session/select`

```json
{
  "plate": "ABC123",
  "documentNumber": "1234567890",
  "businessId": "<uuid>",
  "vehicleId": "<uuid>"
}
```

Revalida placa+documento y que el par pertenezca al match; emite el mismo shape de sesión.

### JWT portal

```json
{
  "typ": "portal",
  "businessId": "<uuid>",
  "customerId": "<uuid>",
  "vehicleId": "<uuid>",
  "plate": "ABC123"
}
```

- Header: `Authorization: Bearer <portal_token>`
- **No** requiere `X-Business-Id`.
- TTL corto (p. ej. 1h). Rate limit por IP en session/select.
- Token portal **no** abre endpoints de cabina (`AuthGuard` rechaza `typ=portal`).

## Endpoints autenticados

Prefijo: `/api/v1/portal/me` · scope = claims del token.

| Método | Ruta | Descripción |
| ------ | ---- | ----------- |
| `GET` | `/portal/me/vehicle` | Ficha del vehículo + último kilometraje registrado |
| `GET` | `/portal/me/services` | Órdenes `COMPLETED` (lista) |
| `GET` | `/portal/me/services/:orderId` | Detalle de una orden completada del vehículo |
| `GET` | `/portal/me/mileage` | Historial de kilometrajes (`vehicle_mileage_logs` + fallback órdenes) |
| `GET` | `/portal/me/maintenance` | Programaciones del vehículo |
| `GET` | `/portal/me/documents` | Capacidad documental (hoy `available: false`) |

Todas las lecturas revalidan que el vehículo del token pertenece al `customerId` del JWT.

### `GET /portal/me/vehicle`

```json
{
  "id": "...",
  "businessId": "...",
  "businessName": "...",
  "plate": "ABC123",
  "brand": "Toyota",
  "line": "Corolla",
  "model": "Corolla",
  "year": 2020,
  "customerDisplayName": "Juan P.",
  "customerType": "PERSON",
  "lastMileage": {
    "mileage": 82000,
    "recordedAt": "2026-01-15T18:00:00.000Z",
    "source": "SERVICE_ORDER",
    "sourceLabel": "Servicio",
    "relatedOrderNumber": "OT-PORTAL-001",
    "relatedServiceName": "Cambio de aceite"
  }
}
```

- `lastMileage` es el **último kilometraje registrado** (log o última orden completada). Puede ser `null`.
- **No** exponer un campo como “kilometraje actual en tiempo real”.
- Nombre del cliente **parcialmente enmascarado**.

### `GET /portal/me/services`

```json
{
  "data": [
    {
      "id": "...",
      "orderNumber": "OT-001",
      "closedAt": "2026-01-15T18:00:00.000Z",
      "mileage": 82000,
      "status": "COMPLETED",
      "businessName": "Taller KONTI",
      "primaryServiceName": "Cambio de aceite",
      "items": [
        { "serviceTypeCode": "CAMBIO_ACEITE", "serviceTypeName": "Cambio de aceite" }
      ]
    }
  ]
}
```

Solo órdenes `COMPLETED`. Sin costos ni actores internos.

### `GET /portal/me/services/:orderId`

```json
{
  "id": "...",
  "orderNumber": "OT-001",
  "closedAt": "2026-01-15T18:00:00.000Z",
  "mileage": 82000,
  "status": "COMPLETED",
  "businessName": "Taller KONTI",
  "plate": "ABC123",
  "items": [
    { "serviceTypeCode": "CAMBIO_ACEITE", "serviceTypeName": "Cambio de aceite" }
  ],
  "products": [
    {
      "productName": "Aceite 5W-30",
      "sku": "ACE-5W30",
      "quantity": 4,
      "unit": "L"
    }
  ],
  "observations": "Revisar nivel en 1000 km.",
  "evidencesAvailable": false,
  "evidences": []
}
```

- Productos: snapshots de `service_order_product_usages` (`productName`, `sku`, `quantity`/`quantityConsumed`, `unit`). **Sin** precio.
- Sin marca de catálogo actual (no hay snapshot de marca).
- `observations`: solo el campo de la orden (visible al cliente). No se exponen notas internas de ítem.
- Evidencias: módulo 08 no implementado → `evidencesAvailable: false`.
- Orden de otro vehículo / no COMPLETED → `404`.

### `GET /portal/me/mileage`

```json
{
  "data": [
    {
      "id": "...",
      "mileage": 82000,
      "recordedAt": "2026-01-15T18:00:00.000Z",
      "source": "SERVICE_ORDER",
      "sourceLabel": "Servicio",
      "businessName": "Taller KONTI",
      "relatedOrderId": "...",
      "relatedOrderNumber": "OT-001",
      "relatedServiceName": "Cambio de aceite"
    }
  ]
}
```

Orígenes del modelo: `SERVICE_ORDER` | `MANUAL` | `IMPORT`. Orden desc por `recordedAt`.

### `GET /portal/me/maintenance`

```json
{
  "data": [
    {
      "id": "...",
      "serviceTypeCode": "CAMBIO_ACEITE",
      "serviceTypeName": "Cambio de aceite",
      "status": "SCHEDULED",
      "nextDueMileage": 90000,
      "nextDueDate": null,
      "everyKm": 5000,
      "everyMonths": null
    }
  ]
}
```

### `GET /portal/me/documents`

```json
{
  "available": false,
  "data": []
}
```

`vehicle_documents` (contrato 15) **no** está en Prisma. El endpoint declara la capacidad sin inventar SOAT/RTM.

## Fuera de alcance (este contrato)

- Login email / rol `CUSTOMER` / invitaciones
- CRUD documental / evidencias (08 / 15)
- Notificaciones, mutaciones
- Portal flota (`14-portal-fleet.md`)
- Precios, stock, actores internos del taller

## QA demo (seed)

| Campo | Valor |
| ----- | ----- |
| Placa | `ABC123` |
| Documento | `1234567890` (CC de Juan Pérez, Taller KONTI) |
| Orden demo | `OT-PORTAL-001` (COMPLETED, con ítem + producto + log de km) |

## Criterios

- Token portal no abre endpoints de cabina.
- Lecturas solo del `vehicleId` del token.
- Fallo de lookup genérico; rate limit en session.
- Productos históricos = snapshots; no reconstruir desde catálogo vigente.
