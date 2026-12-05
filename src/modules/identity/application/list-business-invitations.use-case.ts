/**
 * Lista invitaciones del negocio (pendientes primero) para el directorio de usuarios.
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service.js';

export interface BusinessInvitationItem {
  id: string;
  email: string;
  roleCode: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  acceptedAt: string | null;
  invitedByEmail: string;
}

@Injectable()
export class ListBusinessInvitationsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(businessId: string): Promise<BusinessInvitationItem[]> {
    const rows = await this.prisma.invitation.findMany({
      where: { businessId },
      include: { invitedBy: { select: { email: true } } },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    const now = new Date();
    return rows.map((row) => {
      let status = row.status;
      if (status === 'PENDING' && row.expiresAt <= now) {
        status = 'EXPIRED';
      }
      return {
        id: row.id,
        email: row.email,
        roleCode: row.roleCode,
        status,
        expiresAt: row.expiresAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
        acceptedAt: row.acceptedAt?.toISOString() ?? null,
        invitedByEmail: row.invitedBy.email,
      };
    });
  }
}
