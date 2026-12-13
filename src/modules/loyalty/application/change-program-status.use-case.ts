/** Cambia el estado de un programa (DRAFT|ACTIVE|PAUSED|ARCHIVED). */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type {
  LoyaltyProgramStatus,
  LoyaltyRepositoryPort,
} from './ports/loyalty.repository.port.js';

const ALLOWED: LoyaltyProgramStatus[] = ['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED'];

@Injectable()
export class ChangeLoyaltyProgramStatusUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  execute(input: {
    businessId: string;
    programId: string;
    actorId: string;
    status: LoyaltyProgramStatus;
  }) {
    if (!ALLOWED.includes(input.status)) {
      throw Errors.loyaltyInvalid('Estado de programa inválido.');
    }
    return this.repo.changeProgramStatus(
      input.businessId,
      input.programId,
      input.actorId,
      input.status,
    );
  }
}
