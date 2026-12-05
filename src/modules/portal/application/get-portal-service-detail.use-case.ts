/**
 * Detalle de una orden COMPLETED visible en el portal.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { PORTAL_LOOKUP_REPOSITORY } from '../portal.tokens.js';
import type { PortalAccessClaims } from './portal-session.types.js';
import type {
  PortalCompletedServiceDetail,
  PortalLookupRepositoryPort,
} from './ports/portal-lookup.repository.port.js';

@Injectable()
export class GetPortalServiceDetailUseCase {
  constructor(
    @Inject(PORTAL_LOOKUP_REPOSITORY)
    private readonly lookup: PortalLookupRepositoryPort,
  ) {}

  async execute(
    claims: PortalAccessClaims,
    orderId: string,
  ): Promise<PortalCompletedServiceDetail> {
    const vehicle = await this.lookup.findVehicleForPortal(claims.businessId, claims.vehicleId);
    if (!vehicle || vehicle.customerId !== claims.customerId) {
      throw Errors.vehicleNotFound();
    }
    const detail = await this.lookup.getCompletedService(
      claims.businessId,
      claims.vehicleId,
      orderId,
    );
    if (!detail) {
      throw Errors.serviceOrderNotFound();
    }
    return detail;
  }
}
