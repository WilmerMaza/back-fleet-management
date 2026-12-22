/**
 * Actualiza nombre, descripción y permisos de un rol del negocio (contrato 18).
 *
 * El código no cambia (los usuarios lo referencian en `roleCodes`). Los roles
 * de sistema se pueden ajustar; ADMIN conserva siempre los permisos que dan
 * acceso a Usuarios, Roles y Marca. Reemplazar permisos y actualizar el rol
 * ocurre en una sola transacción.
 */
import { Injectable } from '@nestjs/common';
import { AppError } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import {
  missingAdminLockedPermissions,
  normalizePermissionCodes,
} from '../domain/role-rules.js';
import { ROLE_WITH_PERMISSIONS, RoleView, toRoleView } from './role-view.js';

export interface UpdateRoleInput {
  businessId: string;
  roleId: string;
  name?: string;
  description?: string | null;
  permissionCodes?: string[];
}

@Injectable()
export class UpdateRoleUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(input: UpdateRoleInput): Promise<RoleView> {
    const role = await this.prisma.role.findFirst({
      where: { id: input.roleId, businessId: input.businessId },
    });
    if (!role) {
      throw new AppError('NOT_FOUND', 'Rol no encontrado.', 404);
    }

    const name = input.name?.trim();
    if (input.name !== undefined && (!name || name.length < 2)) {
      throw new AppError('VALIDATION_ERROR', 'El nombre debe tener al menos 2 caracteres.', 400);
    }

    let permissionIds: string[] | null = null;
    if (input.permissionCodes) {
      const codes = normalizePermissionCodes(input.permissionCodes);
      const missing = missingAdminLockedPermissions(role.code, codes);
      if (missing.length) {
        throw new AppError(
          'ADMIN_LOCKED_PERMISSIONS',
          'El rol Administrador debe conservar el acceso a Usuarios, Roles y Marca.',
          400,
          { missing },
        );
      }
      const permissions = await this.prisma.permission.findMany({
        where: { code: { in: codes }, module: { not: 'platform' } },
      });
      if (permissions.length !== codes.length) {
        throw new AppError('INVALID_PERMISSIONS', 'Hay permisos inválidos o de plataforma.', 400);
      }
      permissionIds = permissions.map((permission) => permission.id);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (permissionIds) {
        await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
        if (permissionIds.length) {
          await tx.rolePermission.createMany({
            data: permissionIds.map((permissionId) => ({ roleId: role.id, permissionId })),
          });
        }
      }
      return tx.role.update({
        where: { id: role.id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(input.description !== undefined
            ? { description: input.description?.trim() || null }
            : {}),
        },
        include: ROLE_WITH_PERMISSIONS,
      });
    });

    return toRoleView(updated);
  }
}
