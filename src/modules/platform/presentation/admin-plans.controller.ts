/**
 * Catálogo de planes comerciales KONTI y módulos (consola SUPER_ADMIN).
 */
import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../../shared/authorization/auth.guard.js';
import { Permission } from '../../../shared/authorization/permissions.js';
import { RequirePermission } from '../../../shared/authorization/require-permission.decorator.js';
import { ListPlatformPlansUseCase } from '../application/list-platform-plans.use-case.js';

@Controller('admin/plans')
@UseGuards(AuthGuard)
export class AdminPlansController {
  constructor(private readonly listPlans: ListPlatformPlansUseCase) {}

  @Get()
  @RequirePermission(Permission.PlatformBusinessesRead)
  list() {
    return this.listPlans.execute();
  }
}
