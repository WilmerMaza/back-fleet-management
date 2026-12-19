/**
 * Endpoints públicos de ficha digital (escaneo del QR de registro).
 *
 * Sin JWT de cabina: validación por firma HMAC del link.
 */
import { Controller, Get, Header, Param, Query, StreamableFile } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { GetPublicLoyaltyCardUseCase } from '../application/get-public-card.use-case.js';
import { RenderLoyaltyStampHeroUseCase } from '../application/render-loyalty-stamp-hero.use-case.js';

@Controller('public/loyalty')
export class LoyaltyPublicController {
  constructor(
    private readonly getPublicCard: GetPublicLoyaltyCardUseCase,
    private readonly renderStampHero: RenderLoyaltyStampHeroUseCase,
  ) {}

  /**
   * Imagen de sellos que Google Wallet descarga como heroImage (PNG, o JPEG
   * cuando el programa tiene foto de fondo).
   * Sin JWT: la URL solo viaja dentro del pase de esa tarjeta.
   */
  @Get('stamp-hero/:cardId')
  @Header('Cache-Control', 'public, max-age=300')
  async stampHero(@Param('cardId') cardId: string): Promise<StreamableFile> {
    const image = await this.renderStampHero.execute(cardId);
    return new StreamableFile(image.body, { type: image.contentType });
  }

  @Get('card')
  async card(
    @Query('b') businessId: string | undefined,
    @Query('c') cardId: string | undefined,
    @Query('e') expRaw: string | undefined,
    @Query('s') sig: string | undefined,
  ) {
    if (!businessId || !cardId || !expRaw || !sig) {
      throw Errors.loyaltyInvalid('Faltan parámetros del link de tarjeta.');
    }
    const exp = Number(expRaw);
    if (!Number.isFinite(exp)) {
      throw Errors.loyaltyInvalid('Expiración inválida.');
    }
    return this.getPublicCard.execute({
      businessId,
      cardId,
      exp,
      sig,
    });
  }
}
