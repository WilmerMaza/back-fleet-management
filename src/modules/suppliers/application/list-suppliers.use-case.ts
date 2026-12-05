import { Inject, Injectable } from '@nestjs/common';
import { SUPPLIER_REPOSITORY } from '../suppliers.tokens.js';
import type { SupplierRepositoryPort } from './ports/supplier.repository.port.js';

@Injectable()
export class ListSuppliersUseCase {
  constructor(
    @Inject(SUPPLIER_REPOSITORY)
    private readonly repo: SupplierRepositoryPort,
  ) {}

  execute(businessId: string, query?: { search?: string; activeOnly?: boolean }) {
    return this.repo.list(businessId, query);
  }
}
