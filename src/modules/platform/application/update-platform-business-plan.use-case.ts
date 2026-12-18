/**
 * Cambia el plan comercial KONTI asignado a un negocio (SUPER_ADMIN).
 *
 * Registra auditoría en la misma transacción e invalida la caché de sesiones
 * activas del negocio para aplicar los cambios de forma inmediata.
 */
import { Injectable } from '@nestjs/common';
import { AccessSessionService } from '../../../shared/authorization/access-session.service.js';
import { AppError, Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { AuditService } from '../../audit/audit.service.js';
import {
  GetPlatformBusinessUseCase,
  type PlatformBusinessDetail,
} from './get-platform-business.use-case.js';

export interface UpdatePlatformBusinessPlanInput {
  businessId: string;
  planCode: string;
  actorUserId: string;
}

@Injectable()
export class UpdatePlatformBusinessPlanUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sessions: AccessSessionService,
    private readonly getBusiness: GetPlatformBusinessUseCase,
  ) {}

  async execute(input: UpdatePlatformBusinessPlanInput): Promise<PlatformBusinessDetail> {
    const business = await this.prisma.business.findUnique({
      where: { id: input.businessId },
      include: { plan: { select: { code: true } } },
    });
    if (!business) {
      throw Errors.businessNotFound();
    }

    const planCode = input.planCode.trim().toUpperCase();
    const plan = await this.prisma.plan.findUnique({ where: { code: planCode } });
    if (!plan || !plan.isActive) {
      throw new AppError('PLAN_NOT_FOUND', `El plan ${planCode} no existe o no está activo.`, 404);
    }

    const previousPlanCode = business.plan?.code ?? null;

    await this.prisma.$transaction(async (tx) => {
      await tx.business.update({
        where: { id: input.businessId },
        data: { planId: plan.id },
      });
      await this.audit.record(
        {
          businessId: input.businessId,
          actorUserId: input.actorUserId,
          action: 'business.plan_updated',
          entityType: 'business',
          entityId: input.businessId,
          metadata: { previousPlanCode, planCode: plan.code },
        },
        tx,
      );
    });

    this.sessions.invalidateBusiness(input.businessId);
    return this.getBusiness.execute(input.businessId);
  }
}
