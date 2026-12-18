/**
 * Detalle de un negocio para consola plataforma.
 */
import { Injectable } from '@nestjs/common';
import {
  BUSINESS_MODULE_CODES,
  computeEffectiveModules,
  type BusinessModuleCode,
} from '../../../shared/authorization/business-modules.js';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';

export interface PlatformBusinessDetail {
  id: string;
  name: string;
  legalName: string | null;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  memberCount: number;
  pendingInvitationCount: number;
  plan: {
    id: string;
    code: string;
    name: string;
    modules: string[];
  } | null;
  moduleOverrides: {
    moduleCode: string;
    enabled: boolean;
    reason: string | null;
  }[];
  effectiveModules: BusinessModuleCode[];
}

@Injectable()
export class GetPlatformBusinessUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(businessId: string): Promise<PlatformBusinessDetail> {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      include: {
        plan: { select: { id: true, code: true, name: true, modules: true } },
        moduleOverrides: {
          orderBy: { moduleCode: 'asc' },
          select: { moduleCode: true, enabled: true, reason: true },
        },
        _count: {
          select: {
            memberships: true,
            invitations: { where: { status: 'PENDING' } },
          },
        },
      },
    });
    if (!business) {
      throw Errors.businessNotFound();
    }
    const planModules = business.plan ? business.plan.modules : BUSINESS_MODULE_CODES;
    return {
      id: business.id,
      name: business.name,
      legalName: business.legalName,
      taxId: business.taxId,
      email: business.email,
      phone: business.phone,
      address: business.address,
      status: business.status,
      createdAt: business.createdAt.toISOString(),
      updatedAt: business.updatedAt.toISOString(),
      memberCount: business._count.memberships,
      pendingInvitationCount: business._count.invitations,
      plan: business.plan
        ? {
            id: business.plan.id,
            code: business.plan.code,
            name: business.plan.name,
            modules: business.plan.modules,
          }
        : null,
      moduleOverrides: business.moduleOverrides,
      effectiveModules: computeEffectiveModules(planModules, business.moduleOverrides),
    };
  }
}
