/** Lista programas de fidelización del tenant. */
import { Inject, Injectable } from '@nestjs/common';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type {
  LoyaltyProgramStatus,
  LoyaltyRepositoryPort,
} from './ports/loyalty.repository.port.js';

@Injectable()
export class ListLoyaltyProgramsUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  execute(
    businessId: string,
    query?: { status?: LoyaltyProgramStatus; search?: string },
  ) {
    return this.repo.listPrograms(businessId, query);
  }
}
