/** Lista afiliaciones de un cliente del tenant. */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';

@Injectable()
export class ListCustomerLoyaltyEnrollmentsUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  async execute(businessId: string, customerId: string) {
    if (!(await this.repo.customerExists(businessId, customerId))) {
      throw Errors.loyaltyCustomerNotFound();
    }
    return this.repo.listCustomerEnrollments(businessId, customerId);
  }
}
