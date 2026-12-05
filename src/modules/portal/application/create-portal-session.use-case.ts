/**
 * Abre sesión portal por placa + documento (cédula/NIT).
 *
 * 0 matches → error genérico; 1 → token; N → lista para select.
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
import type { CreatePortalSessionResult } from './portal-session.types.js';

export interface CreatePortalSessionInput {
  plate: string;
  documentNumber: string;
}

@Injectable()
export class CreatePortalSessionUseCase {
  constructor(
    @Inject(PORTAL_LOOKUP_REPOSITORY)
    private readonly lookup: PortalLookupRepositoryPort,
    private readonly tokens: IssuePortalTokenService,
  ) {}

  async execute(input: CreatePortalSessionInput): Promise<CreatePortalSessionResult> {
    if (!isValidPortalPlate(input.plate) || !isValidPortalDocument(input.documentNumber)) {
      throw Errors.portalLookupFailed();
    }
    const plate = normalizePortalPlate(input.plate);
    const document = normalizePortalDocument(input.documentNumber);
    const candidates = await this.lookup.findMatchesByPlate(plate);
    const matches = candidates.filter((row) =>
      documentMatchesStored(document, row.documentNumber, row.nit),
    );
    if (matches.length === 0) {
      throw Errors.portalLookupFailed();
    }
    if (matches.length === 1) {
      return this.tokens.issue(matches[0]!);
    }
    return {
      matches: matches.map((row) => ({
        businessId: row.businessId,
        businessName: row.businessName,
        vehicleId: row.vehicleId,
        plate: row.plate,
        brand: row.brand,
        line: row.line,
      })),
    };
  }
}
