/**
 * Lecturas del portal autenticadas con JWT typ=portal.
 */
import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { GetPortalServiceDetailUseCase } from '../application/get-portal-service-detail.use-case.js';
import { GetPortalVehicleUseCase } from '../application/get-portal-vehicle.use-case.js';
import { ListPortalMaintenanceUseCase } from '../application/list-portal-maintenance.use-case.js';
import { ListPortalMileageUseCase } from '../application/list-portal-mileage.use-case.js';
import { ListPortalServicesUseCase } from '../application/list-portal-services.use-case.js';
import type { PortalAccessClaims } from '../application/portal-session.types.js';
import { CurrentPortal } from './current-portal.decorator.js';
import { PortalAuthGuard } from './portal-auth.guard.js';

@Controller('portal/me')
@UseGuards(PortalAuthGuard)
export class PortalMeController {
  constructor(
    private readonly getVehicle: GetPortalVehicleUseCase,
    private readonly listServices: ListPortalServicesUseCase,
    private readonly getServiceDetail: GetPortalServiceDetailUseCase,
    private readonly listMileage: ListPortalMileageUseCase,
    private readonly listMaintenance: ListPortalMaintenanceUseCase,
  ) {}

  @Get('vehicle')
  vehicle(@CurrentPortal() claims: PortalAccessClaims) {
    return this.getVehicle.execute(claims);
  }

  @Get('services')
  async services(@CurrentPortal() claims: PortalAccessClaims) {
    return { data: await this.listServices.execute(claims) };
  }

  @Get('services/:orderId')
  serviceDetail(
    @CurrentPortal() claims: PortalAccessClaims,
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    return this.getServiceDetail.execute(claims, orderId);
  }

  @Get('mileage')
  async mileage(@CurrentPortal() claims: PortalAccessClaims) {
    return { data: await this.listMileage.execute(claims) };
  }

  @Get('maintenance')
  async maintenance(@CurrentPortal() claims: PortalAccessClaims) {
    return { data: await this.listMaintenance.execute(claims) };
  }

  /**
   * Capacidad documental: vehicle_documents (15) aún no existe en Prisma.
   * Respuesta honesta sin inventar SOAT/RTM.
   */
  @Get('documents')
  documents() {
    return { available: false, data: [] as const };
  }
}
