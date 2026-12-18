/**
 * Quita el logotipo o el isotipo y borra el archivo del almacenamiento.
 *
 * Idempotente: sin archivo (o sin marca propia) responde la vista actual.
 */
import { Inject, Injectable } from '@nestjs/common';
import { BUSINESS_BRANDING_REPOSITORY } from '../branding.tokens.js';
import type { BrandAssetKind } from '../domain/brand-asset.js';
import { toBrandingView, type BrandingView } from '../domain/branding-view.js';
import { BrandAssetFiles } from './brand-asset-files.js';
import type { BusinessBrandingRepositoryPort } from './ports/business-branding.repository.port.js';

@Injectable()
export class RemoveBrandAssetUseCase {
  constructor(
    @Inject(BUSINESS_BRANDING_REPOSITORY)
    private readonly repo: BusinessBrandingRepositoryPort,
    private readonly files: BrandAssetFiles,
  ) {}

  async execute(input: {
    businessId: string;
    actorId: string;
    kind: BrandAssetKind;
  }): Promise<BrandingView> {
    const current = await this.repo.find(input.businessId);
    const field = input.kind === 'logo' ? 'logoUrl' : 'symbolUrl';
    if (!current?.[field]) {
      return toBrandingView(current);
    }
    const { saved, previousUrl } = await this.repo.setAsset(
      input.businessId,
      input.kind,
      null,
      input.actorId,
    );
    await this.files.discard(previousUrl);
    return toBrandingView(saved);
  }
}
