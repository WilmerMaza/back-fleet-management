/**
 * Lista los planes comerciales activos de KONTI y el catálogo de módulos.
 */
import { Injectable } from '@nestjs/common';
import {
  BUSINESS_MODULES_CATALOG,
  type BusinessModuleDefinition,
} from '../../../shared/authorization/business-modules.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';

export interface PlatformPlanView {
  id: string;
  code: string;
  name: string;
  description: string | null;
  modules: string[];
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
}

export interface ListPlatformPlansResult {
  data: PlatformPlanView[];
  catalog: readonly BusinessModuleDefinition[];
}

@Injectable()
export class ListPlatformPlansUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(): Promise<ListPlatformPlansResult> {
    const plans = await this.prisma.plan.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    return {
      data: plans.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description,
        modules: p.modules,
        isActive: p.isActive,
        isDefault: p.isDefault,
        sortOrder: p.sortOrder,
      })),
      catalog: BUSINESS_MODULES_CATALOG,
    };
  }
}
