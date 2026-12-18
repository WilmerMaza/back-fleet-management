/**
 * Restaura la marca KONTI eliminando la marca propia del negocio y sus
 * archivos (logo e isotipo) del almacenamiento.
 *
 * Idempotente: sin marca propia responde igual (vista KONTI).
 */
import { Inject, Injectable } from '@nestjs/common';
import { BUSINESS_BRANDING_REPOSITORY } from '../branding.tokens.js';
import { toBrandingView, type BrandingView } from '../domain/branding-view.js';
import { BrandAssetFiles } from './brand-asset-files.js';
import type { BusinessBrandingRepositoryPort } from './ports/business-branding.repository.port.js';

@Injectable()
export class ResetBusinessBrandingUseCase {
  constructor(
    @Inject(BUSINESS_BRANDING_REPOSITORY)
    private readonly repo: BusinessBrandingRepositoryPort,
    private readonly files: BrandAssetFiles,
  ) {}

  async execute(input: { businessId: string; actorId: string }): Promise<BrandingView> {
    const previous = await this.repo.remove(input.businessId, input.actorId);
    await this.files.discard(previous?.logoUrl, previous?.symbolUrl);
    return toBrandingView(null);
  }
}
