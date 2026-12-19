/**
 * Imagen pública del hero de sellos de una tarjeta.
 *
 * El id de tarjeta es el secreto de la URL (UUID). La imagen no lleva nombre
 * ni documento del cliente. El diseño sale del programa de esa misma tarjeta;
 * si el programa tiene foto de fondo, los sellos se pintan sobre ella con un
 * velo del color de fondo, y si la foto no carga se usa el color sólido.
 */
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { STAMP_BACKGROUND_SCRIM_OPACITY } from '../domain/stamp-background.js';
import {
  renderStampHeroImage,
  type StampHeroImage,
} from '../infrastructure/wallet/loyalty-stamp-hero-png.js';
import {
  buildStampHeroSvg,
  planStampHero,
  resolveStampTheme,
} from '../infrastructure/wallet/loyalty-stamp-hero.js';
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
    const theme = resolveStampTheme({
      backgroundColor: snapshot.design?.backgroundColor,
      filledColor: snapshot.design?.labelColor,
      checkColor: snapshot.design?.foregroundColor,
    });
    const plan = planStampHero(snapshot.visitsInCycle, snapshot.visitsRequired);
    const icon = snapshot.design?.stampIcon === 'oil_drop' ? 'oil_drop' : 'check';
    const background = await this.backgrounds.load(snapshot.design?.stripUrl);
    const svg = buildStampHeroSvg(plan, theme, icon, {
      scrimOpacity: background ? STAMP_BACKGROUND_SCRIM_OPACITY : undefined,
    });
    return renderStampHeroImage(svg, background);
  }
}
