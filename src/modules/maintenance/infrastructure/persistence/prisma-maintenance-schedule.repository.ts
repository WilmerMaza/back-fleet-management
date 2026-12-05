/**
 * Adapter Prisma de maintenance_schedules (contrato 11).
 */
import { Injectable } from '@nestjs/common';
import type {
  MaintenanceRuleType,
  MaintenanceScheduleStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../../../shared/database/prisma.service.js';
import type {
  MaintenanceScheduleRecord,
  MaintenanceScheduleRepositoryPort,
  UpsertFromCompletedOrderInput,
} from '../../application/ports/maintenance-schedule.repository.port.js';
import { evaluateScheduleStatus } from '../../domain/evaluate-schedule.js';

type DbClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class PrismaMaintenanceScheduleRepository
  implements MaintenanceScheduleRepositoryPort
{
  constructor(private readonly prisma: PrismaService) {}

  async list(
    businessId: string,
    filters?: { vehicleId?: string; status?: MaintenanceScheduleStatus },
  ): Promise<MaintenanceScheduleRecord[]> {
    const rows = await this.prisma.maintenanceSchedule.findMany({
      where: {
        businessId,
        ...(filters?.vehicleId ? { vehicleId: filters.vehicleId } : {}),
        ...(filters?.status ? { status: filters.status } : {}),
      },
      orderBy: [{ status: 'asc' }, { nextDueDate: 'asc' }, { nextDueMileage: 'asc' }],
    });
    return rows.map(mapRow);
  }

  async upsertFromCompletedOrder(
    input: UpsertFromCompletedOrderInput,
    tx?: unknown,
  ): Promise<MaintenanceScheduleRecord> {
    const db = (tx as DbClient | undefined) ?? this.prisma;
    const row = await db.maintenanceSchedule.upsert({
      where: {
        businessId_vehicleId_serviceTypeCode: {
          businessId: input.businessId,
          vehicleId: input.vehicleId,
          serviceTypeCode: input.serviceTypeCode,
        },
      },
      create: {
        businessId: input.businessId,
        vehicleId: input.vehicleId,
        serviceTypeId: input.serviceTypeId,
        serviceTypeCode: input.serviceTypeCode,
        ruleType: input.ruleType as MaintenanceRuleType,
        everyKm: input.everyKm,
        everyMonths: input.everyMonths,
        nextDueMileage: input.nextDueMileage,
        nextDueDate: toDate(input.nextDueDate),
        lastServiceMileage: input.lastServiceMileage,
        lastServiceDate: toDate(input.lastServiceDate)!,
        status: 'SCHEDULED',
        sourceOrderId: input.orderId,
      },
      update: {
        serviceTypeId: input.serviceTypeId,
        ruleType: input.ruleType as MaintenanceRuleType,
        everyKm: input.everyKm,
        everyMonths: input.everyMonths,
        nextDueMileage: input.nextDueMileage,
        nextDueDate: toDate(input.nextDueDate),
        lastServiceMileage: input.lastServiceMileage,
        lastServiceDate: toDate(input.lastServiceDate),
        status: 'SCHEDULED',
        sourceOrderId: input.orderId,
      },
    });
    return mapRow(row);
  }

  async evaluateAndPersist(businessId: string): Promise<MaintenanceScheduleRecord[]> {
    const rows = await this.prisma.maintenanceSchedule.findMany({
      where: { businessId },
      include: { vehicle: { select: { currentMileage: true } } },
    });
    const today = new Date().toISOString().slice(0, 10);
    const result: MaintenanceScheduleRecord[] = [];

    for (const row of rows) {
      const next = evaluateScheduleStatus({
        ruleType: row.ruleType,
        status: row.status,
        nextDueMileage: row.nextDueMileage,
        nextDueDate: toIsoDate(row.nextDueDate),
        vehicleMileage: row.vehicle.currentMileage,
        today,
      });
      if (next !== row.status) {
        const updated = await this.prisma.maintenanceSchedule.update({
          where: { id: row.id },
          data: { status: next as MaintenanceScheduleStatus },
        });
        result.push(mapRow(updated));
      } else {
        result.push(mapRow(row));
      }
    }

    return result;
  }
}

function toDate(iso: string | null | undefined): Date | null {
  if (!iso) {
    return null;
  }
  return new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
}

function toIsoDate(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value.toISOString().slice(0, 10);
}

function mapRow(row: {
  id: string;
  businessId: string;
  vehicleId: string;
  serviceTypeId: string;
  serviceTypeCode: string;
  ruleType: MaintenanceRuleType;
  everyKm: number | null;
  everyMonths: number | null;
  nextDueMileage: number | null;
  nextDueDate: Date | null;
  lastServiceMileage: number | null;
  lastServiceDate: Date | null;
  status: MaintenanceScheduleStatus;
  sourceOrderId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): MaintenanceScheduleRecord {
  return {
    id: row.id,
    businessId: row.businessId,
    vehicleId: row.vehicleId,
    serviceTypeId: row.serviceTypeId,
    serviceTypeCode: row.serviceTypeCode,
    ruleType: row.ruleType,
    everyKm: row.everyKm,
    everyMonths: row.everyMonths,
    nextDueMileage: row.nextDueMileage,
    nextDueDate: toIsoDate(row.nextDueDate),
    lastServiceMileage: row.lastServiceMileage,
    lastServiceDate: toIsoDate(row.lastServiceDate),
    status: row.status,
    sourceOrderId: row.sourceOrderId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
