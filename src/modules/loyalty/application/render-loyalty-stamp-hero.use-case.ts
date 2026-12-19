/**
 * Imagen pública del hero de sellos de una tarjeta (Google Wallet).
 *
 * El id de tarjeta es el secreto de la URL (UUID). La imagen no lleva nombre
 * ni documento del cliente. El diseño es la versión publicada del programa;
 * si tiene foto de fondo, los sellos se pintan sobre ella con un velo del
 * color de fondo, y si la foto no carga se usa el color sólido.
 */
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import {
  renderStampHeroImage,
  type StampHeroImage,
} from '../infrastructure/wallet/loyalty-stamp-hero-png.js';
import { buildStampArtSvg } from '../infrastructure/wallet/stamp-art.js';
import { StampBackgroundLoader } from '../infrastructure/wallet/stamp-background-loader.js';
import { loadWalletCardSnapshot } from './load-wallet-card-snapshot.js';

const CARD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class RenderLoyaltyStampHeroUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly backgrounds: StampBackgroundLoader,
  ) {}

  async execute(cardId: string): Promise<StampHeroImage> {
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
    const background = await this.backgrounds.load(snapshot.design.stripUrl);
    const svg = buildStampArtSvg({
      design: snapshot.design,
      visitsInCycle: snapshot.visitsInCycle,
      visitsRequired: snapshot.visitsRequired,
      canvas: 'googleHero',
      withBackground: Boolean(background),
    });
    return renderStampHeroImage(svg, background);
  }
}
