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
        business: { select: { name: true } },
        enrollment: {
          include: {
            program: {
              select: {
                name: true,
                visitsRequired: true,
                status: true,
                rewardDefinitions: {
                  select: { title: true, description: true },
                  orderBy: { createdAt: 'asc' },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });
    if (!card) {
      throw Errors.loyaltyCardNotFound();
    }

    const program = card.enrollment.program;
    const reward = program.rewardDefinitions[0] ?? null;
    const visitsRequired = program.visitsRequired;
    const visitsNeeded = Math.max(0, visitsRequired - card.visitsInCycle);

    return {
      businessName: card.business.name,
      programName: program.name,
      programStatus: program.status,
      rewardTitle: reward?.title ?? null,
      rewardDescription: reward?.description ?? null,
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
