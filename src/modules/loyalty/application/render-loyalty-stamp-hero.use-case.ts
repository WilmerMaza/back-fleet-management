/**
 * PNG público del hero de sellos de una tarjeta.
 *
 * El id de tarjeta es el secreto de la URL (UUID). La imagen no lleva nombre
 * ni documento del cliente. El diseño sale del programa de esa misma tarjeta.
 */
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { renderStampHeroPng } from '../infrastructure/wallet/loyalty-stamp-hero-png.js';
import {
  buildStampHeroSvg,
  planStampHero,
  resolveStampTheme,
} from '../infrastructure/wallet/loyalty-stamp-hero.js';
import { loadWalletCardSnapshot } from './load-wallet-card-snapshot.js';

const CARD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class RenderLoyaltyStampHeroUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(cardId: string): Promise<Buffer> {
    if (!CARD_ID.test(cardId)) {
      throw Errors.loyaltyCardNotFound();
    }
    const card = await this.prisma.loyaltyCard.findFirst({
      where: { id: cardId },
      select: { businessId: true },
    });
    if (!card) {
      throw Errors.loyaltyCardNotFound();
    }
    const snapshot = await loadWalletCardSnapshot(this.prisma, card.businessId, cardId);
    const theme = resolveStampTheme({
      backgroundColor: snapshot.design?.backgroundColor,
      filledColor: snapshot.design?.labelColor,
      checkColor: snapshot.design?.foregroundColor,
    });
    const plan = planStampHero(snapshot.visitsInCycle, snapshot.visitsRequired);
    const icon = snapshot.design?.stampIcon === 'oil_drop' ? 'oil_drop' : 'check';
    return renderStampHeroPng(buildStampHeroSvg(plan, theme, icon));
  }
}
