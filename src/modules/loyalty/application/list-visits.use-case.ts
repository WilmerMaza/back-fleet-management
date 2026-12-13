/** Historial paginado de visitas de una tarjeta. */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';

@Injectable()
export class ListLoyaltyVisitsUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  async execute(
    businessId: string,
    cardId: string,
    page = 1,
    pageSize = 20,
  ) {
    const card = await this.repo.findCard(businessId, cardId);
    if (!card) throw Errors.loyaltyCardNotFound();
    return this.repo.listVisits(businessId, cardId, page, pageSize);
  }
}
