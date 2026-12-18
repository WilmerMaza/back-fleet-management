/**
 * Unitarios: normalización, contraste y nombre visible antes de persistir.
 */
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../../shared/common/app-error.js';
import type { BusinessBrandingRepositoryPort } from './ports/business-branding.repository.port.js';
import { UpdateBusinessBrandingUseCase } from './update-business-branding.use-case.js';

function setup() {
  const repo: BusinessBrandingRepositoryPort = {
    find: vi.fn(),
    upsert: vi.fn(async (_businessId, data) => ({
      ...data,
      logoUrl: null,
      symbolUrl: null,
      updatedAt: new Date('2026-12-18T00:00:00Z'),
    })),
    remove: vi.fn(),
    setAsset: vi.fn(),
  };
  return { repo, useCase: new UpdateBusinessBrandingUseCase(repo) };
}

const base = { businessId: 'biz-1', actorId: 'user-1' };

describe('UpdateBusinessBrandingUseCase', () => {
  it('normaliza colores y nombre antes de guardar', async () => {
    const { repo, useCase } = setup();
    const view = await useCase.execute({
      ...base,
      displayName: '  Lubricantes   del Norte ',
      primaryColor: '1d4ed8',
      accentColor: '#fbbf24',
      sidebarColor: '1e293b',
    });

    expect(repo.upsert).toHaveBeenCalledWith(
      'biz-1',
      {
        displayName: 'Lubricantes del Norte',
        primaryColor: '#1D4ED8',
        accentColor: '#FBBF24',
        sidebarColor: '#1E293B',
      },
      'user-1',
    );
    expect(view.isDefault).toBe(false);
  });

  it('nombre vacío se guarda como null', async () => {
    const { repo, useCase } = setup();
    await useCase.execute({ ...base, displayName: '   ', primaryColor: '#0F5B5B', accentColor: '#19C3B1' });
    expect(vi.mocked(repo.upsert).mock.calls[0][1].displayName).toBeNull();
  });

  it('rechaza hex inválido sin persistir', async () => {
    const { repo, useCase } = setup();
    await expect(
      useCase.execute({ ...base, primaryColor: 'azul', accentColor: '#19C3B1' }),
    ).rejects.toMatchObject({ code: 'BRANDING_INVALID' });
    expect(repo.upsert).not.toHaveBeenCalled();
  });

  it('rechaza contraste insuficiente con 422', async () => {
    const { repo, useCase } = setup();
    const error = await useCase
      .execute({ ...base, primaryColor: '#FFE066', accentColor: '#19C3B1' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({
      code: 'BRANDING_LOW_CONTRAST',
      statusCode: 422,
      details: { issues: ['PRIMARY_LOW_CONTRAST'] },
    });
    expect(repo.upsert).not.toHaveBeenCalled();
  });
});
