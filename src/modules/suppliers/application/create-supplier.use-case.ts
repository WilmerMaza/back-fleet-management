import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import {
  isValidSupplierName,
  normalizeSupplierName,
  normalizeSupplierNit,
} from '../domain/normalize-supplier-name.js';
import { SUPPLIER_REPOSITORY } from '../suppliers.tokens.js';
import type { SupplierRepositoryPort } from './ports/supplier.repository.port.js';

function optionalText(value: string | undefined, max: number): string | null {
  if (value == null) {
    return null;
  }
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, max);
}

@Injectable()
export class CreateSupplierUseCase {
  constructor(
    @Inject(SUPPLIER_REPOSITORY)
    private readonly repo: SupplierRepositoryPort,
  ) {}

  async execute(input: {
    businessId: string;
    actorId: string;
    name: string;
    nit?: string;
    contactName?: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
  }) {
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (!isValidSupplierName(name)) {
      throw Errors.supplierInvalid('El nombre del proveedor es obligatorio.');
    }
    const email = optionalText(input.email, 180)?.toLocaleLowerCase('en-US') ?? null;
    return this.repo.create({
      businessId: input.businessId,
      actorId: input.actorId,
      name,
      normalizedName: normalizeSupplierName(name),
      nit: normalizeSupplierNit(input.nit),
      contactName: optionalText(input.contactName, 180),
      phone: optionalText(input.phone, 40),
      email,
      address: optionalText(input.address, 240),
      notes: optionalText(input.notes, 500),
    });
  }
}
