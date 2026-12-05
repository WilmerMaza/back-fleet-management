/**
 * Reevalúa estados (OVERDUE / UPCOMING / SCHEDULED) y persiste.
 */
import { Inject, Injectable } from '@nestjs/common';
import { MAINTENANCE_SCHEDULE_REPOSITORY } from '../maintenance.tokens.js';
import type { MaintenanceScheduleRepositoryPort } from './ports/maintenance-schedule.repository.port.js';

@Injectable()
export class EvaluateMaintenanceSchedulesUseCase {
  constructor(
    @Inject(MAINTENANCE_SCHEDULE_REPOSITORY)
    private readonly repo: MaintenanceScheduleRepositoryPort,
  ) {}

  execute(businessId: string) {
    return this.repo.evaluateAndPersist(businessId);
  }
}
