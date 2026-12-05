/**
 * Valida JWT con claim typ=portal (no sesión de cabina).
 */
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Errors } from '../../../shared/common/app-error.js';
import type { PortalAccessClaims } from '../application/portal-session.types.js';

export const PORTAL_CLAIMS = Symbol('PORTAL_CLAIMS');

@Injectable()
export class PortalAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      [PORTAL_CLAIMS]?: PortalAccessClaims;
    }>();
    const header = readHeader(request.headers.authorization);
    if (!header?.startsWith('Bearer ')) {
      throw Errors.portalUnauthorized();
    }
    let payload: PortalAccessClaims;
    try {
      payload = this.jwt.verify<PortalAccessClaims>(header.slice(7));
    } catch {
      throw Errors.portalUnauthorized();
    }
    if (
      payload.typ !== 'portal' ||
      !payload.businessId ||
      !payload.customerId ||
      !payload.vehicleId ||
      !payload.plate
    ) {
      throw Errors.portalUnauthorized();
    }
    request[PORTAL_CLAIMS] = payload;
    return true;
  }
}

function readHeader(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value[0];
  }
  return undefined;
}
