/**
 * Lista programaciones del negocio (filtros opcionales vehículo/estado).
 */
import { Inject, Injectable } from '@nestjs/common';
import { MAINTENANCE_SCHEDULE_REPOSITORY } from '../maintenance.tokens.js';
import type {
  MaintenanceScheduleRepositoryPort,
  MaintenanceScheduleStatus,
} from './ports/maintenance-schedule.repository.port.js';

@Injectable()
export class ListMaintenanceSchedulesUseCase {
  constructor(
    @Inject(MAINTENANCE_SCHEDULE_REPOSITORY)
    private readonly repo: MaintenanceScheduleRepositoryPort,
  ) {}

  execute(
    businessId: string,
    filters?: { vehicleId?: string; status?: MaintenanceScheduleStatus },
  ) {
    return this.repo.list(businessId, filters);
  }
}
