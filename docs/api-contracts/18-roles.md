# 18 — Roles y permisos

Implementado en el API (`src/modules/roles`). El frontend lo consume con
`RoleHttpRepository`; el mock conserva la misma firma.

Todos los endpoints filtran por el `businessId` del contexto. Respuestas de
detalle/mutación: `{ "data": Role }`.

```json
{
  "id": "uuid",
  "businessId": "uuid",
  "code": "JEFE_TALLER",
  "name": "Jefe de taller",
  "description": "Supervisa órdenes",
  "isSystem": false,
  "permissionCodes": ["orders.read", "orders.write", "orders.complete"],
  "createdAt": "…",
  "updatedAt": "…"
}
```

## Endpoints

| Método | Ruta | Permiso |
| --- | --- | --- |
| GET | `/businesses/{businessId}/roles` | `roles.read` |
| GET | `/businesses/{businessId}/roles/{roleId}` | `roles.read` |
| POST | `/businesses/{businessId}/roles` | `roles.write` |
| PATCH | `/businesses/{businessId}/roles/{roleId}` | `roles.write` |
| DELETE | `/businesses/{businessId}/roles/{roleId}` (204) | `roles.write` |

No existe `roles.delete` en el catálogo: borrar un rol personalizado se
autoriza con `roles.write`.

### POST

```json
{
  "name": "Jefe de taller",
  "code": "JEFE_TALLER",
  "description": "Supervisa órdenes",
  "permissionCodes": ["orders.read", "orders.write"]
}
```

- `name` 2–120, `description` ≤ 255 (opcional).
- `code` debe cumplir `^[A-Z][A-Z0-9_]{1,58}$` y ser único en el negocio.

### PATCH

Campos opcionales: `name`, `description` (`null` la borra), `permissionCodes`
(reemplaza la lista completa). El `code` nunca cambia.

### DELETE

Solo roles `isSystem: false` que ningún miembro tenga asignado.

## Códigos de permiso

`permissionCodes` usa el catálogo de la tabla `permissions` (seed):
`<dominio>.read` / `<dominio>.write` y acciones puntuales (`orders.complete`,
`inventory.adjust`, `loyalty.redeem`, `sales.confirm`, `settings.branding`,
`users.admin`, …). No hay códigos `nav.*` ni `*.delete`: el frontend deriva el
menú (`nav.*`) desde el dominio (`customers.read` → Clientes).

## Matriz UI

| Acción | Códigos emitidos |
| --- | --- |
| Ver | `<dominio>.read` (aparece en el menú) |
| Editar | `<dominio>.write` (altas y cambios; implica Ver) |
| Extras | acción puntual (`orders.complete`, `inventory.adjust`, …) |

Inventario agrupa también categorías y marcas (`inventory.categories.*`,
`inventory.brands.*`). Los códigos de dominios sin fila en la matriz (p. ej.
ventas) se conservan al guardar.

## Reglas

- Un usuario acumula los `permissionCodes` de todos sus `roleCodes`.
- ADMIN conserva siempre `users.read`, `users.admin`, `roles.read`,
  `roles.write` y `settings.branding`.
- Los roles de sistema se pueden ajustar; no se eliminan.
- Invitar miembros solo admite roles de sistema; los personalizados se asignan
  después desde la edición del usuario.

## Errores

| HTTP | `code` | Caso |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Nombre vacío o corto |
| 400 | `INVALID_ROLE_CODE` | Código con formato inválido |
| 400 | `INVALID_PERMISSIONS` | Algún código no existe en el catálogo o es de plataforma |
| 400 | `ADMIN_LOCKED_PERMISSIONS` | Se intentó quitar un permiso obligatorio a ADMIN (`details.missing`) |
| 404 | `NOT_FOUND` | Rol inexistente en el negocio |
| 409 | `ROLE_CODE_EXISTS` | Código de rol repetido en el negocio |
| 409 | `SYSTEM_ROLE` | Borrar un rol del sistema |
| 409 | `ROLE_IN_USE` | Borrar un rol asignado a algún miembro |

## Miembros (relacionado, contrato de usuarios)

`PATCH /businesses/{businessId}/users/{userId}` rechaza con 409
`SELF_DEACTIVATION` / `SELF_ADMIN_REMOVAL` cuando el actor intenta inactivarse
o quitarse ADMIN, y con `LAST_ADMIN` si el negocio quedaría sin un
administrador activo.
