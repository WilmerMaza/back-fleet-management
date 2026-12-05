import type { MaintenanceScheduleRecord } from '../application/ports/maintenance-schedule.repository.port.js';

export function presentMaintenanceSchedule(row: MaintenanceScheduleRecord) {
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
    nextDueDate: row.nextDueDate,
    lastServiceMileage: row.lastServiceMileage,
    lastServiceDate: row.lastServiceDate,
    status: row.status,
    sourceOrderId: row.sourceOrderId ?? undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
