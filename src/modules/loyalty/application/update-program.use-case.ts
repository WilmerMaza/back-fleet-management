/** Actualiza campos editables de un programa de fidelización. */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';

@Injectable()
export class UpdateLoyaltyProgramUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  async execute(input: {
    businessId: string;
    programId: string;
    actorId: string;
    name?: string;
    description?: string | null;
    visitsRequired?: number;
    repeatable?: boolean;
    startsAt?: string | null;
    endsAt?: string | null;
    rewardTitle?: string;
    rewardDescription?: string | null;
  }) {
    const data: Parameters<LoyaltyRepositoryPort['updateProgram']>[3] = {};
    if (input.name !== undefined) {
      const name = input.name.trim().replace(/\s+/g, ' ');
      if (!name) throw Errors.loyaltyInvalid('El nombre no puede quedar vacío.');
      data.name = name;
    }
    if (input.description !== undefined) {
      data.description =
        input.description == null
          ? null
          : input.description.trim().replace(/\s+/g, ' ').slice(0, 500) || null;
    }
    if (input.visitsRequired !== undefined) {
      if (!Number.isInteger(input.visitsRequired) || input.visitsRequired < 1) {
        throw Errors.loyaltyInvalid('visitsRequired debe ser un entero ≥ 1.');
      }
      data.visitsRequired = input.visitsRequired;
    }
    if (input.repeatable !== undefined) data.repeatable = input.repeatable;
    if (input.startsAt !== undefined) {
      data.startsAt = input.startsAt ? new Date(input.startsAt) : null;
    }
    if (input.endsAt !== undefined) {
      data.endsAt = input.endsAt ? new Date(input.endsAt) : null;
    }
    if (input.rewardTitle !== undefined) {
      const title = input.rewardTitle.trim().replace(/\s+/g, ' ');
      if (!title) throw Errors.loyaltyInvalid('El título de recompensa no puede quedar vacío.');
      data.rewardTitle = title;
    }
    if (input.rewardDescription !== undefined) {
      data.rewardDescription =
        input.rewardDescription == null
          ? null
          : input.rewardDescription.trim().slice(0, 500) || null;
    }
    return this.repo.updateProgram(
      input.businessId,
      input.programId,
      input.actorId,
      data,
    );
  }
}
