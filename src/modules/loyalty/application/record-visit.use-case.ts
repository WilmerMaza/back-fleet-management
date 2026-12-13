/**
 * Registra una visita de fidelización con idempotencia, lock de tarjeta
 * y sync Wallet best-effort post-commit.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { LOYALTY_REPOSITORY, LOYALTY_UNIT_OF_WORK } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';
import type { UnitOfWork } from './ports/unit-of-work.js';
import { SyncWalletPassUseCase } from './sync-wallet-pass.use-case.js';

@Injectable()
export class RecordLoyaltyVisitUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
    @Inject(LOYALTY_UNIT_OF_WORK) private readonly uow: UnitOfWork,
    private readonly walletSync: SyncWalletPassUseCase,
  ) {}

  async execute(input: {
    businessId: string;
    cardId: string;
    actorId: string;
    idempotencyKey: string;
    source?: string;
    occurredAt?: string;
  }) {
    const key = input.idempotencyKey.trim();
    if (!key || key.length > 120) {
      throw Errors.loyaltyInvalid('idempotencyKey es obligatorio (máx. 120).');
    }
    const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
    if (Number.isNaN(occurredAt.getTime())) {
      throw Errors.loyaltyInvalid('occurredAt inválido.');
    }
    const result = await this.uow.run((tx) =>
      this.repo.recordVisit(
        {
          businessId: input.businessId,
          cardId: input.cardId,
          actorId: input.actorId,
          idempotencyKey: key,
          source: input.source?.trim().slice(0, 40) || null,
          occurredAt,
        },
        tx,
      ),
    );

    // Post-commit: sync Wallet síncrono best-effort (no tumba la visita).
    if (!result.replayed) {
      await this.walletSync.syncAllForCard(input.businessId, input.cardId);
    }

    return result;
  }
}
