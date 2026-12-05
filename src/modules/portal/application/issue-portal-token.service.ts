/**
 * Emite JWT de alcance portal (typ=portal), distinto del access de cabina.
 */
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { PortalVehicleMatch } from './ports/portal-lookup.repository.port.js';
import {
  PORTAL_TOKEN_EXPIRES_SEC,
  type PortalAccessClaims,
  type PortalSessionResult,
} from './portal-session.types.js';

@Injectable()
export class IssuePortalTokenService {
  constructor(private readonly jwt: JwtService) {}

  async issue(match: PortalVehicleMatch): Promise<PortalSessionResult> {
    const claims: PortalAccessClaims = {
      typ: 'portal',
      businessId: match.businessId,
      customerId: match.customerId,
      vehicleId: match.vehicleId,
      plate: match.plate,
    };
    const accessToken = await this.jwt.signAsync(claims, {
      expiresIn: PORTAL_TOKEN_EXPIRES_SEC,
    });
    return {
      accessToken,
      expiresIn: PORTAL_TOKEN_EXPIRES_SEC,
      vehicle: {
        id: match.vehicleId,
        businessId: match.businessId,
        businessName: match.businessName,
        plate: match.plate,
        brand: match.brand,
        line: match.line,
      },
    };
  }
}
