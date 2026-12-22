/**
 * Lista roles del negocio (sistema + personalizados) con permissionCodes.
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { ROLE_WITH_PERMISSIONS, RoleView, toRoleView } from './role-view.js';

@Injectable()
export class ListRolesUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(businessId: string): Promise<RoleView[]> {
    const roles = await this.prisma.role.findMany({
      where: { businessId },
      include: ROLE_WITH_PERMISSIONS,
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
    });
    return roles.map(toRoleView);
  }
}
