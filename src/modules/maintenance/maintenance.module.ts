/**
 * Módulo greenfield de programaciones de mantenimiento (contrato 11).
 */
import { Module } from '@nestjs/common';
import { EvaluateMaintenanceSchedulesUseCase } from './application/evaluate-maintenance-schedules.use-case.js';
import { ListMaintenanceSchedulesUseCase } from './application/list-maintenance-schedules.use-case.js';
import { UpsertScheduleFromOrderService } from './application/upsert-schedule-from-order.service.js';
import { PrismaMaintenanceScheduleRepository } from './infrastructure/persistence/prisma-maintenance-schedule.repository.js';
import { MaintenanceSchedulesController } from './presentation/maintenance-schedules.controller.js';
import { MAINTENANCE_SCHEDULE_REPOSITORY } from './maintenance.tokens.js';

@Module({
  controllers: [MaintenanceSchedulesController],
  providers: [
    { provide: MAINTENANCE_SCHEDULE_REPOSITORY, useClass: PrismaMaintenanceScheduleRepository },
    ListMaintenanceSchedulesUseCase,
    EvaluateMaintenanceSchedulesUseCase,
    UpsertScheduleFromOrderService,
  ],
  exports: [UpsertScheduleFromOrderService, MAINTENANCE_SCHEDULE_REPOSITORY],
})
export class MaintenanceModule {}
