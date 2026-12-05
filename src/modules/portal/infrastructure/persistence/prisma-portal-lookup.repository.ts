/**
 * Adapter Prisma del portal: lookup por placa y lecturas acotadas al vehículo.
 */
import { Injectable } from '@nestjs/common';
import { portalMileageSourceLabel } from '../../domain/mileage-source-label.js';
import { PrismaService } from '../../../../shared/database/prisma.service.js';
import type {
  PortalCompletedServiceDetail,
  PortalCompletedServiceSummary,
  PortalLookupRepositoryPort,
  PortalMaintenanceRow,
  PortalMileageRow,
  PortalMileageSummary,
  PortalVehicleMatch,
} from '../../application/ports/portal-lookup.repository.port.js';

@Injectable()
export class PrismaPortalLookupRepository implements PortalLookupRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findMatchesByPlate(plate: string): Promise<PortalVehicleMatch[]> {
    const rows = await this.prisma.vehicle.findMany({
      where: {
        plate,
        status: 'ACTIVE',
        customer: { status: 'ACTIVE' },
        business: { status: 'ACTIVE' },
      },
      include: {
        business: { select: { id: true, name: true } },
        customer: {
          select: {
            id: true,
            type: true,
            firstName: true,
            lastName: true,
            tradeName: true,
            legalName: true,
            documentNumber: true,
            nit: true,
          },
        },
      },
    });
    return rows.map((row) => this.mapMatch(row));
  }

  async findVehicleForPortal(
    businessId: string,
    vehicleId: string,
  ): Promise<PortalVehicleMatch | null> {
    const row = await this.prisma.vehicle.findFirst({
      where: {
        id: vehicleId,
        businessId,
        status: 'ACTIVE',
        customer: { status: 'ACTIVE' },
        business: { status: 'ACTIVE' },
      },
      include: {
        business: { select: { id: true, name: true } },
        customer: {
          select: {
            id: true,
            type: true,
            firstName: true,
            lastName: true,
            tradeName: true,
            legalName: true,
            documentNumber: true,
            nit: true,
          },
        },
      },
    });
    return row ? this.mapMatch(row) : null;
  }

  async resolveLastMileage(
    businessId: string,
    vehicleId: string,
  ): Promise<PortalMileageSummary | null> {
    const rows = await this.listMileage(businessId, vehicleId);
    const first = rows[0];
    if (!first) {
      return null;
    }
    return {
      mileage: first.mileage,
      recordedAt: first.recordedAt,
      source: first.source,
      sourceLabel: first.sourceLabel,
      relatedOrderNumber: first.relatedOrderNumber,
      relatedServiceName: first.relatedServiceName,
    };
  }

  async listCompletedServices(
    businessId: string,
    vehicleId: string,
  ): Promise<PortalCompletedServiceSummary[]> {
    const business = await this.prisma.business.findFirst({
      where: { id: businessId },
      select: { name: true },
    });
    const businessName = business?.name ?? '';
    const orders = await this.prisma.serviceOrder.findMany({
      where: { businessId, vehicleId, status: 'COMPLETED' },
      orderBy: { closedAt: 'desc' },
      include: {
        items: {
          orderBy: { position: 'asc' },
          select: { serviceTypeCode: true, serviceTypeName: true },
        },
      },
    });
    return orders.map((order) => this.mapServiceSummary(order, businessName));
  }

  async getCompletedService(
    businessId: string,
    vehicleId: string,
    orderId: string,
  ): Promise<PortalCompletedServiceDetail | null> {
    const order = await this.prisma.serviceOrder.findFirst({
      where: { id: orderId, businessId, vehicleId, status: 'COMPLETED' },
      include: {
        business: { select: { name: true } },
        vehicle: { select: { plate: true } },
        items: {
          orderBy: { position: 'asc' },
          select: {
            serviceTypeCode: true,
            serviceTypeName: true,
            productUsages: {
              select: {
                productName: true,
                sku: true,
                quantity: true,
                quantityConsumed: true,
                unit: true,
              },
            },
          },
        },
      },
    });
    if (!order) {
      return null;
    }
    const summary = this.mapServiceSummary(order, order.business.name);
    const products = order.items.flatMap((item) =>
      item.productUsages.map((u) => ({
        productName: u.productName,
        sku: u.sku,
        quantity: Number(u.quantityConsumed ?? u.quantity),
        unit: u.unit,
      })),
    );
    return {
      ...summary,
      plate: order.vehicle.plate,
      products,
      observations: order.observations,
      evidencesAvailable: false,
      evidences: [],
    };
  }

  async listMileage(businessId: string, vehicleId: string): Promise<PortalMileageRow[]> {
    const business = await this.prisma.business.findFirst({
      where: { id: businessId },
      select: { name: true },
    });
    const businessName = business?.name ?? '';

    const logs = await this.prisma.vehicleMileageLog.findMany({
      where: { businessId, vehicleId },
      orderBy: { recordedAt: 'desc' },
    });

    const orderIds = [
      ...new Set(
        logs
          .filter((l) => l.source === 'SERVICE_ORDER' && l.sourceId)
          .map((l) => l.sourceId as string),
      ),
    ];
    const orders =
      orderIds.length > 0
        ? await this.prisma.serviceOrder.findMany({
            where: { businessId, id: { in: orderIds } },
            include: {
              items: {
                orderBy: { position: 'asc' },
                select: { serviceTypeName: true },
                take: 1,
              },
            },
          })
        : [];
    const orderById = new Map(orders.map((o) => [o.id, o]));

    if (logs.length > 0) {
      return logs.map((log) => {
        const related =
          log.source === 'SERVICE_ORDER' && log.sourceId
            ? orderById.get(log.sourceId)
            : undefined;
        return {
          id: log.id,
          mileage: log.mileage,
          recordedAt: log.recordedAt.toISOString(),
          source: log.source,
          sourceLabel: portalMileageSourceLabel(log.source),
          businessName,
          relatedOrderId: related?.id ?? null,
          relatedOrderNumber: related?.orderNumber ?? null,
          relatedServiceName: related?.items[0]?.serviceTypeName ?? null,
        };
      });
    }

    // Fallback: sin logs, proyectar km de órdenes completadas (no inventar lecturas).
    const completed = await this.prisma.serviceOrder.findMany({
      where: { businessId, vehicleId, status: 'COMPLETED' },
      orderBy: { closedAt: 'desc' },
      include: {
        items: {
          orderBy: { position: 'asc' },
          select: { serviceTypeName: true },
          take: 1,
        },
      },
    });
    return completed.map((order) => ({
      id: `order-mileage-${order.id}`,
      mileage: order.mileage,
      recordedAt: (order.closedAt ?? order.updatedAt).toISOString(),
      source: 'SERVICE_ORDER',
      sourceLabel: portalMileageSourceLabel('SERVICE_ORDER'),
      businessName,
      relatedOrderId: order.id,
      relatedOrderNumber: order.orderNumber,
      relatedServiceName: order.items[0]?.serviceTypeName ?? null,
    }));
  }

  async listMaintenance(
    businessId: string,
    vehicleId: string,
  ): Promise<PortalMaintenanceRow[]> {
    const rows = await this.prisma.maintenanceSchedule.findMany({
      where: { businessId, vehicleId },
      orderBy: { updatedAt: 'desc' },
      include: {
        serviceType: { select: { name: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      serviceTypeCode: row.serviceTypeCode,
      serviceTypeName: row.serviceType.name,
      status: row.status,
      nextDueMileage: row.nextDueMileage,
      nextDueDate: row.nextDueDate ? row.nextDueDate.toISOString().slice(0, 10) : null,
      everyKm: row.everyKm,
      everyMonths: row.everyMonths,
    }));
  }

  private mapServiceSummary(
    order: {
      id: string;
      orderNumber: string;
      closedAt: Date | null;
      updatedAt: Date;
      mileage: number;
      items: { serviceTypeCode: string; serviceTypeName: string }[];
    },
    businessName: string,
  ): PortalCompletedServiceSummary {
    const items = order.items.map((item) => ({
      serviceTypeCode: item.serviceTypeCode,
      serviceTypeName: item.serviceTypeName,
    }));
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      closedAt: (order.closedAt ?? order.updatedAt).toISOString(),
      mileage: order.mileage,
      status: 'COMPLETED',
      businessName,
      primaryServiceName: items[0]?.serviceTypeName ?? order.orderNumber,
      items,
    };
  }

  private mapMatch(row: {
    id: string;
    businessId: string;
    customerId: string;
    plate: string;
    brand: string;
    line: string;
    model: string | null;
    year: number | null;
    currentMileage: number;
    business: { id: string; name: string };
    customer: {
      id: string;
      type: 'PERSON' | 'COMPANY';
      firstName: string | null;
      lastName: string | null;
      tradeName: string | null;
      legalName: string | null;
      documentNumber: string | null;
      nit: string | null;
    };
  }): PortalVehicleMatch {
    return {
      businessId: row.businessId,
      businessName: row.business.name,
      vehicleId: row.id,
      customerId: row.customerId,
      plate: row.plate,
      brand: row.brand,
      line: row.line,
      model: row.model,
      year: row.year,
      currentMileage: row.currentMileage,
      customerType: row.customer.type,
      firstName: row.customer.firstName,
      lastName: row.customer.lastName,
      tradeName: row.customer.tradeName,
      legalName: row.customer.legalName,
      documentNumber: row.customer.documentNumber,
      nit: row.customer.nit,
    };
  }
}
