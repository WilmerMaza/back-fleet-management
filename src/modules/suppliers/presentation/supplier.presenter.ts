import type { SupplierRecord } from '../application/ports/supplier.repository.port.js';

export function presentSupplier(row: SupplierRecord) {
  return {
    id: row.id,
    businessId: row.businessId,
    name: row.name,
    nit: row.nit,
    contactName: row.contactName,
    phone: row.phone,
    email: row.email,
    address: row.address,
    notes: row.notes,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
