/**
 * Cancela una invitación pendiente del tenant para poder volver a invitar el mismo correo.
 */
import { Injectable } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service.js';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';

export interface RevokeBusinessInvitationInput {
  businessId: string;
  invitationId: string;
  actorUserId: string;
}

@Injectable()
export class RevokeBusinessInvitationUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async execute(input: RevokeBusinessInvitationInput): Promise<{ id: string; status: 'REVOKED' }> {
    const invitation = await this.prisma.invitation.findFirst({
      where: { id: input.invitationId, businessId: input.businessId },
    });
    if (!invitation) {
      throw Errors.invitationNotFound();
    }
    if (invitation.status !== 'PENDING') {
      throw Errors.invitationNotPending();
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.invitation.update({
        where: { id: invitation.id },
        data: { status: 'REVOKED' },
      });
      await this.audit.record(
        {
          businessId: input.businessId,
          actorUserId: input.actorUserId,
          action: 'invitation.revoked',
          entityType: 'invitation',
          entityId: invitation.id,
          metadata: { email: invitation.email, roleCode: invitation.roleCode, scope: 'tenant' },
        },
        tx,
      );
    });

    return { id: invitation.id, status: 'REVOKED' };
  }
}
