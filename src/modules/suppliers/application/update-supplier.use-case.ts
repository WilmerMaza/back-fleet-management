import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import {
  isValidSupplierName,
  normalizeSupplierName,
  normalizeSupplierNit,
} from '../domain/normalize-supplier-name.js';
import { SUPPLIER_REPOSITORY } from '../suppliers.tokens.js';
import type {
  SupplierRepositoryPort,
  SupplierUpdateData,
} from './ports/supplier.repository.port.js';

function optionalText(value: string | null | undefined, max: number): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }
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
export class UpdateSupplierUseCase {
  constructor(
    @Inject(SUPPLIER_REPOSITORY)
    private readonly repo: SupplierRepositoryPort,
  ) {}

  async execute(
    businessId: string,
    id: string,
    actorId: string,
    patch: {
      name?: string;
      nit?: string | null;
      contactName?: string | null;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      notes?: string | null;
    },
  ) {
    const current = await this.repo.findById(businessId, id);
    if (!current) {
      throw Errors.supplierNotFound();
    }

    const data: SupplierUpdateData = {};
    if (patch.name !== undefined) {
      const name = patch.name.trim().replace(/\s+/g, ' ');
      if (!isValidSupplierName(name)) {
        throw Errors.supplierInvalid('El nombre del proveedor es obligatorio.');
      }
      data.name = name;
      data.normalizedName = normalizeSupplierName(name);
    }
    if (patch.nit !== undefined) {
      data.nit = normalizeSupplierNit(patch.nit);
    }
    if (patch.contactName !== undefined) {
      data.contactName = optionalText(patch.contactName, 180) ?? null;
    }
    if (patch.phone !== undefined) {
      data.phone = optionalText(patch.phone, 40) ?? null;
    }
    if (patch.email !== undefined) {
      const email = optionalText(patch.email, 180);
      data.email = email ? email.toLocaleLowerCase('en-US') : null;
    }
    if (patch.address !== undefined) {
      data.address = optionalText(patch.address, 240) ?? null;
    }
    if (patch.notes !== undefined) {
      data.notes = optionalText(patch.notes, 500) ?? null;
    }

    return this.repo.update(businessId, id, actorId, data);
  }
}
