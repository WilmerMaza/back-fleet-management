/**
 * Puerto de lectura del portal (lookup cruzado + ficha/servicios/km/mantenimiento).
 */

export interface PortalVehicleMatch {
  businessId: string;
  businessName: string;
  vehicleId: string;
  customerId: string;
  plate: string;
  brand: string;
  line: string;
  model: string | null;
  year: number | null;
  currentMileage: number;
  customerType: 'PERSON' | 'COMPANY';
  firstName: string | null;
  lastName: string | null;
  tradeName: string | null;
  legalName: string | null;
  /** Solo para filtrar lookup; no se expone en presenters. */
  documentNumber: string | null;
  nit: string | null;
}

export interface PortalMileageSummary {
  mileage: number;
  recordedAt: string | null;
  source: string;
  sourceLabel: string;
  relatedOrderNumber: string | null;
  relatedServiceName: string | null;
}

export interface PortalCompletedServiceSummary {
  id: string;
  orderNumber: string;
  closedAt: string;
  mileage: number;
  status: 'COMPLETED';
  businessName: string;
  primaryServiceName: string;
  items: { serviceTypeCode: string; serviceTypeName: string }[];
}

export interface PortalProductSnapshot {
  productName: string;
  sku: string | null;
  quantity: number;
  unit: string;
}

export interface PortalCompletedServiceDetail extends PortalCompletedServiceSummary {
  plate: string;
  products: PortalProductSnapshot[];
  observations: string | null;
  evidencesAvailable: false;
  evidences: [];
}

export interface PortalMileageRow {
  id: string;
  mileage: number;
  recordedAt: string;
  source: string;
  sourceLabel: string;
  businessName: string;
  relatedOrderId: string | null;
  relatedOrderNumber: string | null;
  relatedServiceName: string | null;
}

export interface PortalMaintenanceRow {
  id: string;
  serviceTypeCode: string;
  serviceTypeName: string;
  status: string;
  nextDueMileage: number | null;
  nextDueDate: string | null;
  everyKm: number | null;
  everyMonths: number | null;
}

export interface PortalLookupRepositoryPort {
  findMatchesByPlate(plate: string): Promise<PortalVehicleMatch[]>;
  findVehicleForPortal(
    businessId: string,
    vehicleId: string,
  ): Promise<PortalVehicleMatch | null>;
  resolveLastMileage(
    businessId: string,
    vehicleId: string,
  ): Promise<PortalMileageSummary | null>;
  listCompletedServices(
    businessId: string,
    vehicleId: string,
  ): Promise<PortalCompletedServiceSummary[]>;
  getCompletedService(
    businessId: string,
    vehicleId: string,
    orderId: string,
  ): Promise<PortalCompletedServiceDetail | null>;
  listMileage(
    businessId: string,
    vehicleId: string,
  ): Promise<PortalMileageRow[]>;
  listMaintenance(
    businessId: string,
    vehicleId: string,
  ): Promise<PortalMaintenanceRow[]>;
}
