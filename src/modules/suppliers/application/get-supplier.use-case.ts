import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { SUPPLIER_REPOSITORY } from '../suppliers.tokens.js';
import type { SupplierRepositoryPort } from './ports/supplier.repository.port.js';

@Injectable()
export class GetSupplierUseCase {
  constructor(
    @Inject(SUPPLIER_REPOSITORY)
    private readonly repo: SupplierRepositoryPort,
  ) {}

  async execute(businessId: string, id: string) {
    const row = await this.repo.findById(businessId, id);
    if (!row) {
      throw Errors.supplierNotFound();
    }
    return row;
  }
}
