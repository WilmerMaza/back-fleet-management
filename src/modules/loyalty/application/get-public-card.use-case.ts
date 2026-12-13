/**
 * Ficha pública de tarjeta vía link firmado (escaneo del QR de registro).
 */
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { verifyCardRegistrationLink } from '../infrastructure/qr/card-registration-link.js';

@Injectable()
export class GetPublicLoyaltyCardUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(input: {
    businessId: string;
    cardId: string;
    exp: number;
    sig: string;
  }) {
    const ok = verifyCardRegistrationLink({
      businessId: input.businessId,
      cardId: input.cardId,
      exp: input.exp,
      sig: input.sig,
    });
    if (!ok) {
      throw Errors.forbidden();
    }

    const card = await this.prisma.loyaltyCard.findFirst({
      where: { businessId: input.businessId, id: input.cardId },
      include: {
        program: {
          select: {
            name: true,
            visitsRequired: true,
            rewardTitle: true,
            rewardDescription: true,
            status: true,
          },
        },
        business: { select: { name: true } },
      },
    });
    if (!card) {
      throw Errors.loyaltyCardNotFound();
    }

    const visitsRequired = card.program.visitsRequired;
    const visitsNeeded = Math.max(0, visitsRequired - card.visitsInCycle);

    return {
      businessName: card.business.name,
      programName: card.program.name,
      programStatus: card.program.status,
      rewardTitle: card.program.rewardTitle,
      rewardDescription: card.program.rewardDescription,
      status: card.status,
      currentCycle: card.currentCycle,
      visitsInCycle: card.visitsInCycle,
      visitsRequired,
      visitsNeeded,
      totalVisits: card.totalVisits,
      lastVisitAt: card.lastVisitAt?.toISOString() ?? null,
    };
  }
}
