/**
 * Detalle de servicio portal: solo órdenes COMPLETED del vehículo del token.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../../../shared/common/app-error.js';
import { GetPortalServiceDetailUseCase } from './get-portal-service-detail.use-case.js';
import type { PortalLookupRepositoryPort } from './ports/portal-lookup.repository.port.js';
import type { PortalAccessClaims } from './portal-session.types.js';

const claims: PortalAccessClaims = {
  typ: 'portal',
  businessId: 'biz-1',
  customerId: 'cust-1',
  vehicleId: 'veh-1',
  plate: 'ABC123',
};

describe('GetPortalServiceDetailUseCase', () => {
  let lookup: PortalLookupRepositoryPort;
  let useCase: GetPortalServiceDetailUseCase;

  beforeEach(() => {
    lookup = {
      findMatchesByPlate: vi.fn(),
      findVehicleForPortal: vi.fn(),
      resolveLastMileage: vi.fn(),
      listCompletedServices: vi.fn(),
      getCompletedService: vi.fn(),
      listMileage: vi.fn(),
      listMaintenance: vi.fn(),
    };
    useCase = new GetPortalServiceDetailUseCase(lookup);
  });

  it('devuelve detalle cuando la orden pertenece al vehículo', async () => {
    vi.mocked(lookup.findVehicleForPortal).mockResolvedValue({
      businessId: 'biz-1',
      businessName: 'Taller',
      vehicleId: 'veh-1',
      customerId: 'cust-1',
      plate: 'ABC123',
      brand: 'Toyota',
      line: 'Corolla',
      model: null,
      year: 2020,
      currentMileage: 1,
      customerType: 'PERSON',
      firstName: 'Juan',
      lastName: 'Pérez',
      tradeName: null,
      legalName: null,
      documentNumber: '1',
      nit: null,
    });
    vi.mocked(lookup.getCompletedService).mockResolvedValue({
      id: 'ord-1',
      orderNumber: 'OT-1',
      closedAt: '2026-01-01T00:00:00.000Z',
      mileage: 1000,
      status: 'COMPLETED',
      businessName: 'Taller',
      primaryServiceName: 'Aceite',
      items: [{ serviceTypeCode: 'CAMBIO_ACEITE', serviceTypeName: 'Aceite' }],
      plate: 'ABC123',
      products: [{ productName: 'Aceite', sku: 'A1', quantity: 4, unit: 'L' }],
      observations: 'Ok',
      evidencesAvailable: false,
      evidences: [],
    });

    const detail = await useCase.execute(claims, 'ord-1');
    expect(detail.products).toHaveLength(1);
    expect(detail.evidencesAvailable).toBe(false);
  });

  it('404 si la orden no existe o no es del vehículo', async () => {
    vi.mocked(lookup.findVehicleForPortal).mockResolvedValue({
      businessId: 'biz-1',
      businessName: 'Taller',
      vehicleId: 'veh-1',
      customerId: 'cust-1',
      plate: 'ABC123',
      brand: 'Toyota',
      line: 'Corolla',
      model: null,
      year: null,
      currentMileage: 0,
      customerType: 'PERSON',
      firstName: 'A',
      lastName: 'B',
      tradeName: null,
      legalName: null,
      documentNumber: '1',
      nit: null,
    });
    vi.mocked(lookup.getCompletedService).mockResolvedValue(null);
    await expect(useCase.execute(claims, 'missing')).rejects.toBeInstanceOf(AppError);
  });
});
