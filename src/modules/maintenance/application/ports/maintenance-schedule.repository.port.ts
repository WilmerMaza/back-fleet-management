/**
 * Persistencia de programaciones de mantenimiento (sin Prisma en Application).
 */
export type MaintenanceRuleType = 'MILEAGE' | 'TIME' | 'WHICHEVER_FIRST' | 'CUSTOM';
export type MaintenanceScheduleStatus =
  | 'SCHEDULED'
  | 'UPCOMING'
  | 'OVERDUE'
  | 'DONE'
  | 'CANCELLED';

export interface MaintenanceScheduleRecord {
  id: string;
  businessId: string;
  vehicleId: string;
  serviceTypeId: string;
  serviceTypeCode: string;
  ruleType: MaintenanceRuleType;
  everyKm: number | null;
  everyMonths: number | null;
  nextDueMileage: number | null;
  nextDueDate: string | null;
  lastServiceMileage: number | null;
  lastServiceDate: string | null;
  status: MaintenanceScheduleStatus;
  sourceOrderId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertFromCompletedOrderInput {
  businessId: string;
  orderId: string;
  vehicleId: string;
  serviceTypeId: string;
  serviceTypeCode: string;
  ruleType: MaintenanceRuleType;
  everyKm: number | null;
  everyMonths: number | null;
  nextDueMileage: number | null;
  nextDueDate: string | null;
  lastServiceMileage: number;
  lastServiceDate: string;
}

export interface MaintenanceScheduleRepositoryPort {
  list(
    businessId: string,
    filters?: { vehicleId?: string; status?: MaintenanceScheduleStatus },
  ): Promise<MaintenanceScheduleRecord[]>;

  upsertFromCompletedOrder(
    input: UpsertFromCompletedOrderInput,
    tx?: unknown,
  ): Promise<MaintenanceScheduleRecord>;

  evaluateAndPersist(businessId: string): Promise<MaintenanceScheduleRecord[]>;
}
