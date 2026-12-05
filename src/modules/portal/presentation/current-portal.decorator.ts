import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { PortalAccessClaims } from '../application/portal-session.types.js';
import { PORTAL_CLAIMS } from './portal-auth.guard.js';

export const CurrentPortal = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): PortalAccessClaims => {
    const request = ctx.switchToHttp().getRequest<{ [PORTAL_CLAIMS]?: PortalAccessClaims }>();
    const claims = request[PORTAL_CLAIMS];
    if (!claims) {
      throw new Error('PortalAuthGuard no adjuntó claims');
    }
    return claims;
  },
);
