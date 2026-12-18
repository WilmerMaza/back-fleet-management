/**
 * Sube el logotipo o el isotipo del negocio.
 *
 * Flujo: validar tamaño → normalizar a PNG (puerto de imágenes) → guardar en
 * el almacenamiento con clave única → registrar la URL (TX + auditoría) →
 * descartar el archivo anterior. Si la base de datos falla, se borra el
 * objeto recién subido para no dejar huérfanos.
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { FILE_STORAGE, type FileStoragePort } from '../../../shared/storage/file-storage.port.js';
import { BRAND_ASSET_IMAGE_PROCESSOR, BUSINESS_BRANDING_REPOSITORY } from '../branding.tokens.js';
import {
  BRAND_ASSET_MAX_BYTES,
  brandAssetKey,
  type BrandAssetKind,
} from '../domain/brand-asset.js';
import { toBrandingView, type BrandingView } from '../domain/branding-view.js';
import { BrandAssetFiles } from './brand-asset-files.js';
import type { BrandAssetImageProcessorPort } from './ports/brand-asset-image.processor.port.js';
import type { BusinessBrandingRepositoryPort } from './ports/business-branding.repository.port.js';

export interface UploadBrandAssetInput {
  businessId: string;
  actorId: string;
  kind: BrandAssetKind;
  file: Buffer | undefined;
}

@Injectable()
export class UploadBrandAssetUseCase {
  constructor(
    @Inject(BUSINESS_BRANDING_REPOSITORY)
    private readonly repo: BusinessBrandingRepositoryPort,
    @Inject(BRAND_ASSET_IMAGE_PROCESSOR)
    private readonly images: BrandAssetImageProcessorPort,
    @Inject(FILE_STORAGE)
    private readonly storage: FileStoragePort,
    private readonly files: BrandAssetFiles,
  ) {}

  async execute(input: UploadBrandAssetInput): Promise<BrandingView> {
    if (!input.file || input.file.length === 0) {
      throw Errors.brandingAssetInvalid('Adjunta una imagen en el campo `file`.');
    }
    if (input.file.length > BRAND_ASSET_MAX_BYTES) {
      throw Errors.brandingAssetInvalid('La imagen supera el máximo de 512 KB.', {
        maxBytes: BRAND_ASSET_MAX_BYTES,
      });
    }

    const png = await this.images.normalize(input.kind, input.file);
    const stored = await this.storage.put({
      key: brandAssetKey(input.businessId, input.kind, randomUUID()),
      body: png,
      contentType: 'image/png',
    });

    let result: Awaited<ReturnType<BusinessBrandingRepositoryPort['setAsset']>>;
    try {
      result = await this.repo.setAsset(input.businessId, input.kind, stored.url, input.actorId);
    } catch (error) {
      await this.files.discard(stored.url);
      throw error;
    }
    await this.files.discard(result.previousUrl);
    return toBrandingView(result.saved);
  }
}
