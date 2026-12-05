/**
 * Completa el login portal cuando hubo varios talleres/vehículos candidatos.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import {
  documentMatchesStored,
  isValidPortalDocument,
  isValidPortalPlate,
  normalizePortalDocument,
  normalizePortalPlate,
} from '../domain/normalize-portal-lookup.js';
import { PORTAL_LOOKUP_REPOSITORY } from '../portal.tokens.js';
import { IssuePortalTokenService } from './issue-portal-token.service.js';
import type { PortalLookupRepositoryPort } from './ports/portal-lookup.repository.port.js';
import type { PortalSessionResult } from './portal-session.types.js';

export interface SelectPortalSessionInput {
  plate: string;
  documentNumber: string;
  businessId: string;
  vehicleId: string;
}

@Injectable()
export class SelectPortalSessionUseCase {
  constructor(
    @Inject(PORTAL_LOOKUP_REPOSITORY)
    private readonly lookup: PortalLookupRepositoryPort,
    private readonly tokens: IssuePortalTokenService,
  ) {}

  async execute(input: SelectPortalSessionInput): Promise<PortalSessionResult> {
    if (!isValidPortalPlate(input.plate) || !isValidPortalDocument(input.documentNumber)) {
      throw Errors.portalLookupFailed();
    }
    const plate = normalizePortalPlate(input.plate);
    const document = normalizePortalDocument(input.documentNumber);
    const match = await this.lookup.findVehicleForPortal(input.businessId, input.vehicleId);
    if (
      !match ||
      match.plate !== plate ||
      !documentMatchesStored(document, match.documentNumber, match.nit)
    ) {
      throw Errors.portalLookupFailed();
    }
    return this.tokens.issue(match);
  }
}
