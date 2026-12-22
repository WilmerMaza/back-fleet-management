/**
 * Reglas puras de roles del negocio (contrato 18).
 *
 * - El rol ADMIN no puede perder los permisos que le dan acceso a Usuarios,
 *   Roles y Marca: si los pierde, nadie del negocio podría restaurarlos.
 * - El código de rol personalizado sigue el formato aceptado por el alta.
 *
 * Sin Prisma ni Nest: se prueba con Vitest puro.
 */

export const ADMIN_ROLE_CODE = 'ADMIN';

/** Permisos que ADMIN conserva siempre (evita cerrarse la puerta). */
export const ADMIN_LOCKED_PERMISSIONS: readonly string[] = [
  'users.read',
  'users.admin',
  'roles.read',
  'roles.write',
  'settings.branding',
];

export const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,58}$/;

/** Devuelve los permisos bloqueados que faltarían al guardar ADMIN. */
export function missingAdminLockedPermissions(
  roleCode: string,
  permissionCodes: readonly string[],
): string[] {
  if (roleCode !== ADMIN_ROLE_CODE) {
    return [];
  }
  const granted = new Set(permissionCodes);
  return ADMIN_LOCKED_PERMISSIONS.filter((code) => !granted.has(code));
}

/** Quita duplicados y espacios de una lista de códigos de permiso. */
export function normalizePermissionCodes(codes: readonly string[]): string[] {
  return [...new Set(codes.map((code) => code.trim()).filter(Boolean))];
}
