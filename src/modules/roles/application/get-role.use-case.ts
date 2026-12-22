/**
 * Detalle de un rol del negocio con sus permisos (contrato 18).
 */
import { Injectable } from '@nestjs/common';
import { AppError } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { ROLE_WITH_PERMISSIONS, RoleView, toRoleView } from './role-view.js';

@Injectable()
export class GetRoleUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(businessId: string, roleId: string): Promise<RoleView> {
    const role = await this.prisma.role.findFirst({
      where: { id: roleId, businessId },
      include: ROLE_WITH_PERMISSIONS,
    });
    if (!role) {
      throw new AppError('NOT_FOUND', 'Rol no encontrado.', 404);
    }
    return toRoleView(role);
  }
}
