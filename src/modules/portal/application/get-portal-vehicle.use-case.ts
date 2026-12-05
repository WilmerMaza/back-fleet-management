/**
 * Ficha pública del vehículo acotada al JWT portal.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { maskCustomerDisplayName } from '../domain/mask-customer-name.js';
import { PORTAL_LOOKUP_REPOSITORY } from '../portal.tokens.js';
import type { PortalAccessClaims } from './portal-session.types.js';
import type {
  PortalLookupRepositoryPort,
  PortalMileageSummary,
} from './ports/portal-lookup.repository.port.js';

export interface PortalVehicleView {
  id: string;
  businessId: string;
  businessName: string;
  plate: string;
  brand: string;
  line: string;
  model?: string;
  year?: number;
  customerDisplayName: string;
  customerType: 'PERSON' | 'COMPANY';
  lastMileage: PortalMileageSummary | null;
}

@Injectable()
export class GetPortalVehicleUseCase {
  constructor(
    @Inject(PORTAL_LOOKUP_REPOSITORY)
    private readonly lookup: PortalLookupRepositoryPort,
  ) {}

  async execute(claims: PortalAccessClaims): Promise<PortalVehicleView> {
    const row = await this.lookup.findVehicleForPortal(claims.businessId, claims.vehicleId);
    if (!row || row.customerId !== claims.customerId) {
      throw Errors.vehicleNotFound();
    }
    const lastMileage = await this.lookup.resolveLastMileage(claims.businessId, claims.vehicleId);
    return {
      id: row.vehicleId,
      businessId: row.businessId,
      businessName: row.businessName,
      plate: row.plate,
      brand: row.brand,
      line: row.line,
      model: row.model ?? undefined,
      year: row.year ?? undefined,
      customerDisplayName: maskCustomerDisplayName({
        type: row.customerType,
        firstName: row.firstName,
        lastName: row.lastName,
        tradeName: row.tradeName,
        legalName: row.legalName,
      }),
      customerType: row.customerType,
      lastMileage,
    };
  }
}
