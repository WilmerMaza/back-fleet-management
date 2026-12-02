/**
 * Restauración A3: emite access sin rotar el refresh.
 *
 * Valida cookie/JWT refresh, fila vigente (familia, no revocada, no expirada),
 * usuario ACTIVE vía SessionIssuer. No claim, no create, no revokeFamily por reuso.
 */
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { hashRefreshToken } from '../domain/token-hash.js';
import { SessionIssuer, type SessionResponse } from './session.issuer.js';

interface RefreshJwtPayload {
  sub: string;
  type?: string;
  activeBusinessId?: string;
  familyId?: string;
  sid?: string;
}

@Injectable()
export class RestoreSessionUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly sessions: SessionIssuer,
  ) {}

  async execute(refreshToken: string): Promise<SessionResponse> {
    let payload: RefreshJwtPayload;
    try {
      payload = this.jwt.verify<RefreshJwtPayload>(refreshToken);
    } catch {
      throw Errors.unauthorized();
    }
    if (payload.type !== 'refresh' || !payload.sub) {
      throw Errors.unauthorized();
    }

    const tokenHash = hashRefreshToken(refreshToken);
    const current = await this.prisma.authRefreshSession.findUnique({
      where: { tokenHash },
    });
    if (!current || current.userId !== payload.sub) {
      throw Errors.unauthorized();
    }
    if (current.revokedAt) {
      throw Errors.unauthorized();
    }
    if (current.expiresAt.getTime() <= Date.now()) {
      throw Errors.unauthorized();
    }

    if (current.activeBusinessId === null) {
      const pending = await this.prisma.businessRegistrationRequest.findFirst({
        where: { applicantUserId: current.userId, status: 'PENDING' },
        include: {
          business: true,
          applicant: true,
        },
      });
      if (pending) {
        const membership = await this.prisma.userBusinessMembership.findUnique({
          where: {
            userId_businessId: { userId: current.userId, businessId: pending.businessId },
          },
        });
        if (membership) {
          return this.sessions.composeOnboardingResponse(
            pending.applicant,
            {
              roleCodes: membership.roleCodes,
              business: pending.business,
            },
            pending.status,
            refreshToken,
            current.familyId,
            current.id,
          );
        }
      }
    }

    return this.sessions.issueAccessOnly(
      current.userId,
      current.activeBusinessId,
      refreshToken,
      current.familyId,
      current.id,
    );
  }
}
