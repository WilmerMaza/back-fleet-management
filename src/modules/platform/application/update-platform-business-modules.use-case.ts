/**
 * Actualiza overrides puntuales de módulos para un negocio (SUPER_ADMIN).
 *
 * Permite activar un módulo fuera del plan (`enabled: true`), desactivar un
 * módulo opcional incluido en el plan (`enabled: false`), o eliminar el
 * override (`enabled: null`) para volver a heredar del plan.
 */
import { Injectable } from '@nestjs/common';
import { AccessSessionService } from '../../../shared/authorization/access-session.service.js';
import {
  isCoreBusinessModule,
  isValidBusinessModuleCode,
} from '../../../shared/authorization/business-modules.js';
import { AppError, Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { AuditService } from '../../audit/audit.service.js';
import {
  GetPlatformBusinessUseCase,
  type PlatformBusinessDetail,
} from './get-platform-business.use-case.js';

export interface ModuleOverrideChange {
  moduleCode: string;
  /** `true` activa, `false` desactiva, `null` elimina el override (hereda del plan). */
  enabled: boolean | null;
  reason?: string | null;
}

export interface UpdatePlatformBusinessModulesInput {
  businessId: string;
  overrides: ModuleOverrideChange[];
  actorUserId: string;
}

@Injectable()
export class UpdatePlatformBusinessModulesUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sessions: AccessSessionService,
    private readonly getBusiness: GetPlatformBusinessUseCase,
  ) {}

  async execute(input: UpdatePlatformBusinessModulesInput): Promise<PlatformBusinessDetail> {
    const business = await this.prisma.business.findUnique({
      where: { id: input.businessId },
      select: { id: true },
    });
    if (!business) {
      throw Errors.businessNotFound();
    }

    for (const item of input.overrides) {
      if (!isValidBusinessModuleCode(item.moduleCode)) {
        throw new AppError(
          'INVALID_MODULE_CODE',
          `El módulo "${item.moduleCode}" no existe en el catálogo KONTI.`,
          400,
        );
      }
      if (item.enabled === false && isCoreBusinessModule(item.moduleCode)) {
        throw new AppError(
          'CORE_MODULE_REQUIRED',
          `El módulo "${item.moduleCode}" es core y no puede deshabilitarse.`,
          400,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of input.overrides) {
        if (item.enabled === null) {
          await tx.businessModuleOverride.deleteMany({
            where: { businessId: input.businessId, moduleCode: item.moduleCode },
          });
        } else {
          await tx.businessModuleOverride.upsert({
            where: {
              businessId_moduleCode: {
                businessId: input.businessId,
                moduleCode: item.moduleCode,
              },
            },
            create: {
              businessId: input.businessId,
              moduleCode: item.moduleCode,
              enabled: item.enabled,
              reason: item.reason?.trim() || null,
              updatedByUserId: input.actorUserId,
            },
            update: {
              enabled: item.enabled,
              reason: item.reason?.trim() || null,
              updatedByUserId: input.actorUserId,
            },
          });
        }
      }

      await this.audit.record(
        {
          businessId: input.businessId,
          actorUserId: input.actorUserId,
          action: 'business.modules_updated',
          entityType: 'business',
          entityId: input.businessId,
          metadata: {
            changes: input.overrides.map((o) => ({
              moduleCode: o.moduleCode,
              enabled: o.enabled,
            })),
          },
        },
        tx,
      );
    });

    this.sessions.invalidateBusiness(input.businessId);
    return this.getBusiness.execute(input.businessId);
  }
}
