# Cache AuthGuard — TTL 15s

## Qué es

Cache in-memory por proceso (`AccessSessionCache`) usado por `AccessSessionService.resolveContext` tras validar el access JWT.

- Clave: `familyId:businessId` (`__platform__` si no hay negocio activo).
- En hit se exige `cached.userId === payload.sub` (aislamiento de identidad).
- Invalidación: `invalidateFamily(familyId)` tras logout / refresh fallido / `revokeFamily` (post-commit).

## Configuración

| Variable | Valor | Efecto |
| --- | --- | --- |
| `AUTH_SESSION_CACHE_TTL_MS` | `15000` | Cache activo (~15s) |
| `AUTH_SESSION_CACHE_TTL_MS` | `0` | Desactivado (comportamiento previo; 3–4 Prisma/request) |

Default del helper de código sigue siendo `0` si la env no está definida (tests/hardening). Entorno local y `.env.example` usan `15000`.

No hay Redis ni invalidación distribuida entre isolates.

## Consistencia eventual (máx. 15s)

Tras cambiar roles/permisos o membresía en BD, un access token ya emitido puede seguir resolviendo el `RequestContext` cacheado hasta que expire el TTL o se invalide la familia.

Implicaciones:

- Revocación de sesión / logout: invalidación inmediata de familia en ese proceso.
- Cambio de roles sin logout: hasta 15s de permisos “viejos” en ese isolate.
- Varios isolates (p. ej. Fluid): cada uno tiene su propio Map; el techo por isolate es el TTL.

Aceptable para KONTI en etapa temprana; no sustituye revalidación de familia activa en miss.
