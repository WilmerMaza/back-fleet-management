/**
 * Upsert de programación al completar una orden (paso 5 del contrato 06).
 *
 * No-op si la orden no trae próximo km/fecha. Lee `everyKm`/`everyMonths`
 * del catálogo cuando existen; si no, defaults 10000 / 6.
 */
import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { MAINTENANCE_SCHEDULE_REPOSITORY } from '../maintenance.tokens.js';
import type {
  MaintenanceRuleType,
  MaintenanceScheduleRepositoryPort,
} from './ports/maintenance-schedule.repository.port.js';

export interface OrderForMaintenanceUpsert {
  id: string;
  businessId: string;
  vehicleId: string;
  mileage: number;
  nextMaintenanceMileage: number | null;
  nextMaintenanceDate: string | null;
  maintenanceRule: string | null;
  items: Array<{
    serviceTypeId: string;
    serviceTypeCode: string;
  }>;
}

@Injectable()
export class UpsertScheduleFromOrderService {
  constructor(
    @Inject(MAINTENANCE_SCHEDULE_REPOSITORY)
    private readonly repo: MaintenanceScheduleRepositoryPort,
    private readonly prisma: PrismaService,
  ) {}

  async execute(order: OrderForMaintenanceUpsert, tx?: unknown): Promise<void> {
    if (order.nextMaintenanceMileage == null && !order.nextMaintenanceDate) {
      return;
    }
    const primary = order.items[0];
    if (!primary) {
      return;
    }

    const serviceType = await this.prisma.serviceType.findFirst({
      where: { businessId: order.businessId, id: primary.serviceTypeId },
      select: { parameters: true },
    });
    const params =
      serviceType?.parameters && typeof serviceType.parameters === 'object'
        ? (serviceType.parameters as Record<string, unknown>)
        : {};
    const everyKm =
      typeof params['defaultEveryKm'] === 'number' ? params['defaultEveryKm'] : 10000;
    const everyMonths =
      typeof params['defaultEveryMonths'] === 'number'
        ? params['defaultEveryMonths']
        : 6;

    const rule = (order.maintenanceRule ?? 'WHICHEVER_FIRST') as MaintenanceRuleType;
    const lastServiceDate = new Date().toISOString().slice(0, 10);
    const nextDueMileage =
      order.nextMaintenanceMileage ?? order.mileage + everyKm;
    let nextDueDate = order.nextMaintenanceDate;
    if (!nextDueDate) {
      const d = new Date(`${lastServiceDate}T00:00:00.000Z`);
      d.setUTCMonth(d.getUTCMonth() + everyMonths);
      nextDueDate = d.toISOString().slice(0, 10);
    }

    await this.repo.upsertFromCompletedOrder(
      {
        businessId: order.businessId,
        orderId: order.id,
        vehicleId: order.vehicleId,
        serviceTypeId: primary.serviceTypeId,
        serviceTypeCode: primary.serviceTypeCode,
        ruleType: rule,
        everyKm,
        everyMonths,
        nextDueMileage,
        nextDueDate,
        lastServiceMileage: order.mileage,
        lastServiceDate,
      },
      tx,
    );
  }
}
