/**
 * Adaptador Prisma del catálogo de proveedores.
 */
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../../shared/database/prisma.service.js';
import { Errors } from '../../../../shared/common/app-error.js';
import type {
  SupplierCreateInput,
  SupplierRecord,
  SupplierRepositoryPort,
  SupplierUpdateData,
} from '../../application/ports/supplier.repository.port.js';

@Injectable()
export class PrismaSupplierRepository implements SupplierRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    businessId: string,
    query?: { search?: string; activeOnly?: boolean },
  ): Promise<SupplierRecord[]> {
    const where: Prisma.SupplierWhereInput = { businessId };
    if (query?.activeOnly) {
      where.isActive = true;
    }
    if (query?.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { nit: { contains: term, mode: 'insensitive' } },
        { contactName: { contains: term, mode: 'insensitive' } },
      ];
    }
    const rows = await this.prisma.supplier.findMany({
      where,
      orderBy: { name: 'asc' },
    });
    return rows.map((row) => this.map(row));
  }

  async findById(businessId: string, id: string): Promise<SupplierRecord | null> {
    const row = await this.prisma.supplier.findFirst({ where: { businessId, id } });
    return row ? this.map(row) : null;
  }

  async create(input: SupplierCreateInput): Promise<SupplierRecord> {
    try {
      const row = await this.prisma.supplier.create({
        data: {
          id: randomUUID(),
          businessId: input.businessId,
          name: input.name,
          normalizedName: input.normalizedName,
          nit: input.nit,
          contactName: input.contactName,
          phone: input.phone,
          email: input.email,
          address: input.address,
          notes: input.notes,
          isActive: true,
          createdBy: input.actorId,
          updatedBy: input.actorId,
        },
      });
      return this.map(row);
    } catch (error) {
      this.rethrowUnique(error);
      throw error;
    }
  }

  async update(
    businessId: string,
    id: string,
    actorId: string,
    data: SupplierUpdateData,
  ): Promise<SupplierRecord> {
    const current = await this.findById(businessId, id);
    if (!current) {
      throw Errors.supplierNotFound();
    }
    try {
      const row = await this.prisma.supplier.update({
        where: { id },
        data: {
          ...(data.name != null ? { name: data.name } : {}),
          ...(data.normalizedName != null ? { normalizedName: data.normalizedName } : {}),
          ...(data.nit !== undefined ? { nit: data.nit } : {}),
          ...(data.contactName !== undefined ? { contactName: data.contactName } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.email !== undefined ? { email: data.email } : {}),
          ...(data.address !== undefined ? { address: data.address } : {}),
          ...(data.notes !== undefined ? { notes: data.notes } : {}),
          updatedBy: actorId,
        },
      });
      return this.map(row);
    } catch (error) {
      this.rethrowUnique(error);
      throw error;
    }
  }

  async setActive(
    businessId: string,
    id: string,
    actorId: string,
    isActive: boolean,
  ): Promise<SupplierRecord> {
    const current = await this.findById(businessId, id);
    if (!current) {
      throw Errors.supplierNotFound();
    }
    const row = await this.prisma.supplier.update({
      where: { id },
      data: { isActive, updatedBy: actorId },
    });
    return this.map(row);
  }

  private rethrowUnique(error: unknown): void {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
      return;
    }
    const target = error.meta?.target;
    const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
    if (fields.some((f) => f.includes('nit'))) {
      throw Errors.supplierNitExists();
    }
    throw Errors.supplierNameExists();
  }

  private map(row: {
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
  }): SupplierRecord {
    return {
      id: row.id,
      businessId: row.businessId,
      name: row.name,
      normalizedName: row.normalizedName,
      nit: row.nit,
      contactName: row.contactName,
      phone: row.phone,
      email: row.email,
      address: row.address,
      notes: row.notes,
      isActive: row.isActive,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
