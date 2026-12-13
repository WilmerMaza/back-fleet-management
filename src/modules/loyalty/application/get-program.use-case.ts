/** Obtiene un programa de fidelización del tenant. */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';

@Injectable()
export class GetLoyaltyProgramUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  async execute(businessId: string, programId: string) {
    const program = await this.repo.findProgram(businessId, programId);
    if (!program) {
      throw Errors.loyaltyProgramNotFound();
    }
    return program;
  }
}
