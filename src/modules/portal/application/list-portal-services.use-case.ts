/**
 * Historial de órdenes completadas visibles en el portal.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { PORTAL_LOOKUP_REPOSITORY } from '../portal.tokens.js';
import type { PortalAccessClaims } from './portal-session.types.js';
import type {
  PortalCompletedServiceSummary,
  PortalLookupRepositoryPort,
} from './ports/portal-lookup.repository.port.js';

@Injectable()
export class ListPortalServicesUseCase {
  constructor(
    @Inject(PORTAL_LOOKUP_REPOSITORY)
    private readonly lookup: PortalLookupRepositoryPort,
  ) {}

  async execute(claims: PortalAccessClaims): Promise<PortalCompletedServiceSummary[]> {
    const vehicle = await this.lookup.findVehicleForPortal(claims.businessId, claims.vehicleId);
    if (!vehicle || vehicle.customerId !== claims.customerId) {
      throw Errors.vehicleNotFound();
    }
    return this.lookup.listCompletedServices(claims.businessId, claims.vehicleId);
  }
}
