/**
 * Resolución de módulos efectivos habilitados para un Business.
 *
 * Lee el Plan asignado al negocio y sus overrides puntuales
 * (`BusinessModuleOverride`). Si un negocio legado aún no tiene `planId`
 * (p. ej. fixtures de test sin backfill), otorga todos los módulos del catálogo
 * para mantener compatibilidad hacia atrás.
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import {
  BUSINESS_MODULE_CODES,
  computeEffectiveModules,
  type BusinessModuleCode,
} from './business-modules.js';

@Injectable()
export class BusinessEntitlementsService {
  constructor(private readonly prisma: PrismaService) {}

  async getEffectiveModules(businessId: string): Promise<BusinessModuleCode[]> {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: {
        plan: { select: { modules: true } },
        moduleOverrides: { select: { moduleCode: true, enabled: true } },
      },
    });

    if (!business) {
      return [];
    }

    const planModules = business.plan ? business.plan.modules : BUSINESS_MODULE_CODES;
    return computeEffectiveModules(planModules, business.moduleOverrides);
  }
}
