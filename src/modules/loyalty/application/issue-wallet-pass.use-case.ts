/**
 * Emisión de pase Wallet (Apple/Google).
 *
 * Mientras no estén los adapters PassKit / Google API + credenciales,
 * responde 503 LOYALTY_WALLET_NOT_CONFIGURED (sin inventar installUrl falso).
 */
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import {
  isAppleWalletConfigured,
  isGoogleWalletConfigured,
} from '../infrastructure/wallet/wallet-env.js';

@Injectable()
export class IssueWalletPassUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(input: {
    businessId: string;
    cardId: string;
    actorId: string;
    provider: 'APPLE' | 'GOOGLE';
  }) {
    const card = await this.prisma.loyaltyCard.findFirst({
      where: { businessId: input.businessId, id: input.cardId },
      select: { id: true },
    });
    if (!card) {
      throw Errors.loyaltyCardNotFound();
    }

    if (input.provider === 'APPLE' && !isAppleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }
    if (input.provider === 'GOOGLE' && !isGoogleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }

    // Credenciales presentes: adapters reales (PassKit / Google) pendientes de cablear.
    // No devolver un installUrl inventado.
    throw Errors.loyaltyWalletNotConfigured();
  }
}
