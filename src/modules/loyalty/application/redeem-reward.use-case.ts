/**
 * Redime una recompensa AVAILABLE.
 *
 * Tras el commit sincroniza los pases Wallet de la tarjeta (best-effort) para
 * que el pase deje de mostrar la recompensa como disponible.
 */
import { Inject, Injectable } from '@nestjs/common';
import { LOYALTY_REPOSITORY, LOYALTY_UNIT_OF_WORK } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';
import type { UnitOfWork } from './ports/unit-of-work.js';
import { SyncWalletPassUseCase } from './sync-wallet-pass.use-case.js';

@Injectable()
export class RedeemLoyaltyRewardUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
    @Inject(LOYALTY_UNIT_OF_WORK) private readonly uow: UnitOfWork,
    private readonly walletSync: SyncWalletPassUseCase,
  ) {}

  async execute(input: {
    businessId: string;
    rewardId: string;
    actorId: string;
    notes?: string;
  }) {
    const reward = await this.uow.run((tx) =>
      this.repo.redeemReward(
        {
          businessId: input.businessId,
          rewardId: input.rewardId,
          actorId: input.actorId,
          notes: input.notes?.trim().slice(0, 500) || null,
        },
        tx,
      ),
    );

    await this.walletSync.syncAllForCard(input.businessId, reward.cardId);

    return reward;
  }
}
