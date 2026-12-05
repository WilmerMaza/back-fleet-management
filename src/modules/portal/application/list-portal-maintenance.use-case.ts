/**
 * Programaciones de mantenimiento del vehículo del token portal.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { PORTAL_LOOKUP_REPOSITORY } from '../portal.tokens.js';
import type { PortalAccessClaims } from './portal-session.types.js';
import type {
  PortalLookupRepositoryPort,
  PortalMaintenanceRow,
} from './ports/portal-lookup.repository.port.js';

@Injectable()
export class ListPortalMaintenanceUseCase {
  constructor(
    @Inject(PORTAL_LOOKUP_REPOSITORY)
    private readonly lookup: PortalLookupRepositoryPort,
  ) {}

  async execute(claims: PortalAccessClaims): Promise<PortalMaintenanceRow[]> {
    const vehicle = await this.lookup.findVehicleForPortal(claims.businessId, claims.vehicleId);
    if (!vehicle || vehicle.customerId !== claims.customerId) {
      throw Errors.vehicleNotFound();
    }
    return this.lookup.listMaintenance(claims.businessId, claims.vehicleId);
  }
}
