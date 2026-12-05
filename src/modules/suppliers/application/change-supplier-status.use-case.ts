import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { SUPPLIER_REPOSITORY } from '../suppliers.tokens.js';
import type { SupplierRepositoryPort } from './ports/supplier.repository.port.js';

@Injectable()
export class ChangeSupplierStatusUseCase {
  constructor(
    @Inject(SUPPLIER_REPOSITORY)
    private readonly repo: SupplierRepositoryPort,
  ) {}

  async execute(businessId: string, id: string, actorId: string, isActive: boolean) {
    const current = await this.repo.findById(businessId, id);
    if (!current) {
      throw Errors.supplierNotFound();
    }
    return this.repo.setActive(businessId, id, actorId, isActive);
  }
}
