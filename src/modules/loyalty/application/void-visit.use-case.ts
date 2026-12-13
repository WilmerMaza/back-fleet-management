/** Anula lógicamente una visita y recalcula el progreso de la tarjeta. */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { LOYALTY_REPOSITORY, LOYALTY_UNIT_OF_WORK } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';
import type { UnitOfWork } from './ports/unit-of-work.js';

@Injectable()
export class VoidLoyaltyVisitUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
    @Inject(LOYALTY_UNIT_OF_WORK) private readonly uow: UnitOfWork,
  ) {}

  async execute(input: {
    businessId: string;
    visitId: string;
    actorId: string;
    reason: string;
  }) {
    const reason = input.reason.trim().replace(/\s+/g, ' ');
    if (!reason || reason.length > 500) {
      throw Errors.loyaltyInvalid('El motivo de anulación es obligatorio (máx. 500).');
    }
    return this.uow.run((tx) =>
      this.repo.voidVisit(
        {
          businessId: input.businessId,
          visitId: input.visitId,
          actorId: input.actorId,
          reason,
        },
        tx,
      ),
    );
  }
}
