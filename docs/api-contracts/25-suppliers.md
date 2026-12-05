# 25 — Proveedores

Catálogo de proveedores por negocio. Usado en recepción de compra (`supplierId` + snapshot `supplierName`).

Complementa [`09-inventory.md`](./09-inventory.md). No incluye CxP, órdenes de compra ni contactos múltiples.

## Endpoints

Base: `/businesses/{businessId}/suppliers`

- `GET /?search=&activeOnly=` — listado
- `GET /{id}` — detalle
- `POST /` — alta
- `PATCH /{id}` — edición
- `POST /{id}/status` — `{ "isActive": boolean }`

## Body create / update

| Campo | Tipo | Notas |
| --- | --- | --- |
| `name` | string 1–180 | Obligatorio en create |
| `nit` | string? ≤30 | Único por negocio si no vacío |
| `contactName` | string? ≤180 | |
| `phone` | string? ≤40 | |
| `email` | string? ≤180 | |
| `address` | string? ≤240 | |
| `notes` | string? ≤500 | |

## Response

```json
{
  "id": "uuid",
  "businessId": "uuid",
  "name": "Lubricantes del Norte",
  "nit": "900123456",
  "contactName": "Ana Pérez",
  "phone": "3001234567",
  "email": "compras@ejemplo.com",
  "address": null,
  "notes": null,
  "isActive": true,
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

Listado: `{ "data": [ … ] }`.

## Reglas

- Tenant = `businessId` del path/contexto.
- Nombre normalizado único por negocio (trim + minúsculas + espacios colapsados).
- NIT único parcial por negocio cuando no es null/vacío.
- Desactivar no borra; recepciones históricas conservan `supplierName` snapshot.
- No eliminar físico en MVP (sin endpoint DELETE).

## Recepción de compra

`POST …/purchase-receipts` exige `supplierId` (UUID activo del tenant). El backend copia `name` → `supplierName` (snapshot). Respuesta incluye `supplierId` nullable + `supplierName` siempre. Filas antiguas pueden tener `supplierId` null.

## Permisos

- `suppliers.read` / `suppliers.write`
- ADMIN e INVENTORY: read+write
- OPERATOR: read
