/**
 * Presentación común de un rol con sus `permissionCodes` (listado, detalle,
 * alta y edición comparten la misma forma del contrato 18).
 */
import type { Prisma } from '@prisma/client';

export type RoleWithPermissions = Prisma.RoleGetPayload<{
  include: { permissions: { include: { permission: true } } };
}>;

export interface RoleView {
  id: string;
  businessId: string | null;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissionCodes: string[];
  createdAt: string;
  updatedAt: string;
}

export const ROLE_WITH_PERMISSIONS = {
  permissions: { include: { permission: true } },
} as const;

export function toRoleView(role: RoleWithPermissions): RoleView {
  return {
    id: role.id,
    businessId: role.businessId,
    code: role.code,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissionCodes: role.permissions.map((rp) => rp.permission.code),
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
  };
}
