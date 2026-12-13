/**
 * Afilia un cliente existente a un programa ACTIVE.
 * No registra visita.
 */
import { Inject, Injectable } from '@nestjs/common';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';

@Injectable()
export class EnrollLoyaltyCustomerUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  execute(input: {
    businessId: string;
    programId: string;
    customerId: string;
    actorId: string;
    source?: string;
  }) {
    return this.repo.enrollCustomer({
      businessId: input.businessId,
      programId: input.programId,
      customerId: input.customerId,
      actorId: input.actorId,
      source: input.source?.trim().slice(0, 40) || null,
    });
  }
}
