/**
 * Endpoints públicos de ficha digital (escaneo del QR de registro).
 *
 * Sin JWT de cabina: validación por firma HMAC del link.
 */
import { Controller, Get, Query } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { GetPublicLoyaltyCardUseCase } from '../application/get-public-card.use-case.js';

@Controller('public/loyalty')
export class LoyaltyPublicController {
  constructor(private readonly getPublicCard: GetPublicLoyaltyCardUseCase) {}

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
