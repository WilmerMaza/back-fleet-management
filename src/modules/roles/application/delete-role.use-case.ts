/**
 * Elimina un rol personalizado del negocio (contrato 18).
 *
 * Los roles de sistema no se eliminan. Tampoco un rol asignado a algún
 * miembro: dejaría usuarios con un `roleCode` huérfano.
 */
import { Injectable } from '@nestjs/common';
import { AppError } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';

@Injectable()
export class DeleteRoleUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(businessId: string, roleId: string): Promise<void> {
    const role = await this.prisma.role.findFirst({ where: { id: roleId, businessId } });
    if (!role) {
      throw new AppError('NOT_FOUND', 'Rol no encontrado.', 404);
    }
    if (role.isSystem) {
      throw new AppError('SYSTEM_ROLE', 'Los roles de sistema no se pueden eliminar.', 409);
    }

    const assigned = await this.prisma.userBusinessMembership.count({
      where: { businessId, roleCodes: { has: role.code } },
    });
    if (assigned > 0) {
      throw new AppError(
        'ROLE_IN_USE',
        `El rol está asignado a ${assigned === 1 ? '1 usuario' : `${assigned} usuarios`}. Quítalo antes de eliminarlo.`,
        409,
        { assigned },
      );
    }

    await this.prisma.role.delete({ where: { id: role.id } });
  }
}
