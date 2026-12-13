/** Consulta la tarjeta interna de fidelización. */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';

@Injectable()
export class GetLoyaltyCardUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  async execute(businessId: string, cardId: string) {
    const card = await this.repo.findCard(businessId, cardId);
    if (!card) throw Errors.loyaltyCardNotFound();
    return card;
  }
}
