/**
 * HTTP de programaciones de mantenimiento (contrato 11).
 */
import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../../shared/authorization/auth.guard.js';
import { Permission } from '../../../shared/authorization/permissions.js';
import { RequirePermission } from '../../../shared/authorization/require-permission.decorator.js';
import { EvaluateMaintenanceSchedulesUseCase } from '../application/evaluate-maintenance-schedules.use-case.js';
import { ListMaintenanceSchedulesUseCase } from '../application/list-maintenance-schedules.use-case.js';
import { ListMaintenanceSchedulesQueryDto } from './dto/maintenance-schedule.dto.js';
import { presentMaintenanceSchedule } from './maintenance-schedule.presenter.js';

@Controller('businesses/:businessId/maintenance-schedules')
@UseGuards(AuthGuard)
export class MaintenanceSchedulesController {
  constructor(
    private readonly listSchedules: ListMaintenanceSchedulesUseCase,
    private readonly evaluateSchedules: EvaluateMaintenanceSchedulesUseCase,
  ) {}

  @Get()
  @RequirePermission(Permission.MaintenanceRead)
  async list(
    @Param('businessId') businessId: string,
    @Query() query: ListMaintenanceSchedulesQueryDto,
  ) {
    const rows = await this.listSchedules.execute(businessId, {
      vehicleId: query.vehicleId,
      status: query.status,
    });
    return { data: rows.map(presentMaintenanceSchedule) };
  }

  @Post('evaluate')
  @RequirePermission(Permission.MaintenanceRead)
  async evaluate(@Param('businessId') businessId: string) {
    const rows = await this.evaluateSchedules.execute(businessId);
    return { data: rows.map(presentMaintenanceSchedule) };
  }
}
