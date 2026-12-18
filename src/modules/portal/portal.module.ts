/**
 * Portal cliente particular: sesión por placa+documento y lecturas read-only.
 */
import { Module } from '@nestjs/common';
import { BrandingModule } from '../branding/branding.module.js';
import { CreatePortalSessionUseCase } from './application/create-portal-session.use-case.js';
import { GetPortalServiceDetailUseCase } from './application/get-portal-service-detail.use-case.js';
import { GetPortalVehicleUseCase } from './application/get-portal-vehicle.use-case.js';
import { IssuePortalTokenService } from './application/issue-portal-token.service.js';
import { ListPortalMaintenanceUseCase } from './application/list-portal-maintenance.use-case.js';
import { ListPortalMileageUseCase } from './application/list-portal-mileage.use-case.js';
import { ListPortalServicesUseCase } from './application/list-portal-services.use-case.js';
import { SelectPortalSessionUseCase } from './application/select-portal-session.use-case.js';
import { PrismaPortalLookupRepository } from './infrastructure/persistence/prisma-portal-lookup.repository.js';
import { PortalAuthGuard } from './presentation/portal-auth.guard.js';
import { PortalMeController } from './presentation/portal-me.controller.js';
import { PortalSessionController } from './presentation/portal-session.controller.js';
import { PORTAL_LOOKUP_REPOSITORY } from './portal.tokens.js';

@Module({
  imports: [BrandingModule],
  controllers: [PortalSessionController, PortalMeController],
  providers: [
    { provide: PORTAL_LOOKUP_REPOSITORY, useClass: PrismaPortalLookupRepository },
    IssuePortalTokenService,
    CreatePortalSessionUseCase,
    SelectPortalSessionUseCase,
    GetPortalVehicleUseCase,
    ListPortalServicesUseCase,
    GetPortalServiceDetailUseCase,
    ListPortalMileageUseCase,
    ListPortalMaintenanceUseCase,
    PortalAuthGuard,
  ],
})
export class PortalModule {}
