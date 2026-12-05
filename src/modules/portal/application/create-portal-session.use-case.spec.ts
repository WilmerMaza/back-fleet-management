/**
 * Unit: match placa+documento y denegación genérica.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../../../shared/common/app-error.js';
import { CreatePortalSessionUseCase } from './create-portal-session.use-case.js';
import type { PortalLookupRepositoryPort } from './ports/portal-lookup.repository.port.js';
import { IssuePortalTokenService } from './issue-portal-token.service.js';

function match(overrides: Partial<Awaited<ReturnType<PortalLookupRepositoryPort['findMatchesByPlate']>>[number]> = {}) {
  return {
    businessId: 'biz-1',
    businessName: 'Taller',
    vehicleId: 'veh-1',
    customerId: 'cust-1',
    plate: 'ABC123',
    brand: 'Toyota',
    line: 'Corolla',
    model: 'Corolla',
    year: 2020,
    currentMileage: 1000,
    customerType: 'PERSON' as const,
    firstName: 'Juan',
    lastName: 'Pérez',
    tradeName: null,
    legalName: null,
    documentNumber: '1234567890',
    nit: null,
    ...overrides,
  };
}

describe('CreatePortalSessionUseCase', () => {
  let lookup: PortalLookupRepositoryPort;
  let tokens: IssuePortalTokenService;
  let useCase: CreatePortalSessionUseCase;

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
    tokens = {
      issue: vi.fn(async (m) => ({
        accessToken: 'tok',
        expiresIn: 3600,
        vehicle: {
          id: m.vehicleId,
          businessId: m.businessId,
          businessName: m.businessName,
          plate: m.plate,
          brand: m.brand,
          line: m.line,
        },
      })),
    } as unknown as IssuePortalTokenService;
    useCase = new CreatePortalSessionUseCase(lookup, tokens);
  });

  it('emite token con un solo match', async () => {
    vi.mocked(lookup.findMatchesByPlate).mockResolvedValue([match()]);
    const result = await useCase.execute({ plate: 'abc-123', documentNumber: '1234567890' });
    expect(result).toMatchObject({ accessToken: 'tok' });
    expect(tokens.issue).toHaveBeenCalledOnce();
  });

  it('devuelve matches si hay varios', async () => {
    vi.mocked(lookup.findMatchesByPlate).mockResolvedValue([
      match({ businessId: 'b1', vehicleId: 'v1' }),
      match({ businessId: 'b2', vehicleId: 'v2', businessName: 'Otro' }),
    ]);
    const result = await useCase.execute({ plate: 'ABC123', documentNumber: '1234567890' });
    expect(result).toEqual({
      matches: expect.arrayContaining([
        expect.objectContaining({ businessId: 'b1' }),
        expect.objectContaining({ businessId: 'b2' }),
      ]),
    });
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('falla genérico si el documento no coincide', async () => {
    vi.mocked(lookup.findMatchesByPlate).mockResolvedValue([match()]);
    await expect(
      useCase.execute({ plate: 'ABC123', documentNumber: '9999999999' }),
    ).rejects.toMatchObject({ code: 'PORTAL_LOOKUP_FAILED' } satisfies Partial<AppError>);
  });
});
