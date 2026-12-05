export interface SupplierRecord {
  id: string;
  businessId: string;
  name: string;
  normalizedName: string;
  nit: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface SupplierCreateInput {
  businessId: string;
  actorId: string;
  name: string;
  normalizedName: string;
  nit: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
}

export interface SupplierUpdateData {
  name?: string;
  normalizedName?: string;
  nit?: string | null;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
}

export interface SupplierRepositoryPort {
  list(
    businessId: string,
    query?: { search?: string; activeOnly?: boolean },
  ): Promise<SupplierRecord[]>;
  findById(businessId: string, id: string): Promise<SupplierRecord | null>;
  create(input: SupplierCreateInput): Promise<SupplierRecord>;
  update(
    businessId: string,
    id: string,
    actorId: string,
    data: SupplierUpdateData,
  ): Promise<SupplierRecord>;
  setActive(
    businessId: string,
    id: string,
    actorId: string,
    isActive: boolean,
  ): Promise<SupplierRecord>;
}
