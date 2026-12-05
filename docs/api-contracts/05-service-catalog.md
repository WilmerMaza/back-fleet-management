# 05 — Service catalog

## Endpoints

- `GET /businesses/{businessId}/service-types`
- `POST /businesses/{businessId}/service-types`
- `PATCH /businesses/{businessId}/service-types/{id}`

## Entidad

```json
{
  "code": "CAMBIO_ACEITE",
  "name": "Cambio de aceite",
  "category": "MANTENIMIENTO",
  "status": "ACTIVE",
  "salePrice": "30000.00",
  "parameters": { "defaultEveryKm": 10000, "defaultEveryMonths": 6 }
}
```

`salePrice` es opcional (`string` decimal con 2 decimales o `null`). Es el precio de venta vigente de mano de obra (DT-04 desbloqueado). No incluye IVA ni costo. El front mapea `price` ↔ `salePrice`.

## Reglas

- `code` unique por negocio, uppercase.
- Listado ordenado por `code` ascendente (clave operativa del catálogo).
- Desactivar (`INACTIVE`) no elimina historial.
- Nuevos tipos (SOAT, LLANTAS, etc.) no requieren migración de esquema del núcleo.
- Cambiar `salePrice` en el catálogo **no** reescribe órdenes ni documentos históricos (el snapshot irá en la línea de cobro cuando exista).
