/**
 * Unitarios de subida y retiro de archivos de marca con dobles de puertos:
 * validación de tamaño, descarte del archivo anterior y limpieza si la
 * base de datos falla.
 */
import { describe, expect, it, vi } from 'vitest';
import type { AppLogger } from '../../../shared/logging/app-logger.js';
import type { FileStoragePort } from '../../../shared/storage/file-storage.port.js';
import { BRAND_ASSET_MAX_BYTES } from '../domain/brand-asset.js';
import type { BrandingSource } from '../domain/branding-view.js';
import { BrandAssetFiles } from './brand-asset-files.js';
import type { BusinessBrandingRepositoryPort } from './ports/business-branding.repository.port.js';
import { RemoveBrandAssetUseCase } from './remove-brand-asset.use-case.js';
import { ResetBusinessBrandingUseCase } from './reset-business-branding.use-case.js';
import { UploadBrandAssetUseCase } from './upload-brand-asset.use-case.js';

const BASE = 'https://cdn.test';

function row(overrides: Partial<BrandingSource> = {}): BrandingSource {
  return {
    displayName: null,
    primaryColor: '#0F5B5B',
    accentColor: '#19C3B1',
    logoUrl: null,
    symbolUrl: null,
    updatedAt: new Date('2026-12-18T00:00:00Z'),
    ...overrides,
  };
}

function setup() {
  const storage: FileStoragePort = {
    put: vi.fn(async ({ key }) => ({ key, url: `${BASE}/${key}` })),
    delete: vi.fn(async () => undefined),
    keyFromUrl: (url) => (url.startsWith(`${BASE}/`) ? url.slice(BASE.length + 1) : null),
  };
  const repo: BusinessBrandingRepositoryPort = {
    find: vi.fn(),
    upsert: vi.fn(),
    remove: vi.fn(),
    setAsset: vi.fn(async (_b, _k, url) => ({
      saved: row({ symbolUrl: url }),
      previousUrl: `${BASE}/businesses/b1/branding/symbol-old.png`,
    })),
  };
  const images = { normalize: vi.fn(async () => Buffer.from('png')) };
  const logger = { warn: vi.fn() } as unknown as AppLogger;
  const files = new BrandAssetFiles(storage, logger);
  return {
    storage,
    repo,
    images,
    upload: new UploadBrandAssetUseCase(repo, images, storage, files),
    remove: new RemoveBrandAssetUseCase(repo, files),
    reset: new ResetBusinessBrandingUseCase(repo, files),
  };
}

const input = { businessId: 'b1', actorId: 'u1', kind: 'symbol' as const };

describe('UploadBrandAssetUseCase', () => {
  it('normaliza, guarda, registra y descarta el archivo anterior', async () => {
    const { upload, storage, images } = setup();
    const view = await upload.execute({ ...input, file: Buffer.from('img') });

    expect(images.normalize).toHaveBeenCalledWith('symbol', Buffer.from('img'));
    expect(storage.put).toHaveBeenCalledWith(
      expect.objectContaining({
        key: expect.stringMatching(/^businesses\/b1\/branding\/symbol-.+\.png$/),
        contentType: 'image/png',
      }),
    );
    expect(view.symbolUrl).toMatch(/^https:\/\/cdn\.test\/businesses\/b1\/branding\/symbol-/);
    expect(storage.delete).toHaveBeenCalledWith('businesses/b1/branding/symbol-old.png');
  });

  it('rechaza archivo vacío o mayor a 512 KB sin tocar el almacenamiento', async () => {
    const { upload, storage } = setup();
    await expect(upload.execute({ ...input, file: undefined })).rejects.toMatchObject({
      code: 'BRANDING_ASSET_INVALID',
    });
    await expect(
      upload.execute({ ...input, file: Buffer.alloc(BRAND_ASSET_MAX_BYTES + 1) }),
    ).rejects.toMatchObject({ code: 'BRANDING_ASSET_INVALID' });
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('si la base de datos falla borra el objeto recién subido', async () => {
    const { upload, storage, repo } = setup();
    vi.mocked(repo.setAsset).mockRejectedValueOnce(new Error('db down'));

    await expect(upload.execute({ ...input, file: Buffer.from('img') })).rejects.toThrow('db down');
    const putKey = vi.mocked(storage.put).mock.calls[0][0].key;
    expect(storage.delete).toHaveBeenCalledWith(putKey);
  });

  it('un fallo al borrar el archivo anterior no rompe la subida', async () => {
    const { upload, storage } = setup();
    vi.mocked(storage.delete).mockRejectedValueOnce(new Error('r2 down'));
    await expect(upload.execute({ ...input, file: Buffer.from('img') })).resolves.toBeTruthy();
  });
});

describe('RemoveBrandAssetUseCase / ResetBusinessBrandingUseCase', () => {
  it('sin archivo no escribe nada', async () => {
    const { remove, repo } = setup();
    vi.mocked(repo.find).mockResolvedValueOnce(row());
    await remove.execute(input);
    expect(repo.setAsset).not.toHaveBeenCalled();
  });

  it('quitar el isotipo borra su objeto', async () => {
    const { remove, repo, storage } = setup();
    vi.mocked(repo.find).mockResolvedValueOnce(row({ symbolUrl: `${BASE}/x.png` }));
    await remove.execute(input);
    expect(repo.setAsset).toHaveBeenCalledWith('b1', 'symbol', null, 'u1');
    expect(storage.delete).toHaveBeenCalled();
  });

  it('restaurar KONTI borra logo e isotipo propios e ignora URLs ajenas', async () => {
    const { reset, repo, storage } = setup();
    vi.mocked(repo.remove).mockResolvedValueOnce(
      row({ logoUrl: `${BASE}/logo.png`, symbolUrl: 'https://otro.test/s.png' }),
    );
    const view = await reset.execute({ businessId: 'b1', actorId: 'u1' });
    expect(view.isDefault).toBe(true);
    expect(storage.delete).toHaveBeenCalledTimes(1);
    expect(storage.delete).toHaveBeenCalledWith('logo.png');
  });
});
