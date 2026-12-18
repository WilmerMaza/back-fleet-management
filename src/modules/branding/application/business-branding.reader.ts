/**
 * Lectura de la marca de un negocio (KONTI si no hay marca propia).
 *
 * Exportado por `BrandingModule` para que otros módulos (portal) incluyan la
 * marca sin tocar la tabla ni importar casos de uso internos.
 */
import { Inject, Injectable } from '@nestjs/common';
import { BUSINESS_BRANDING_REPOSITORY } from '../branding.tokens.js';
import { toBrandingView, type BrandingView } from '../domain/branding-view.js';
import type { BusinessBrandingRepositoryPort } from './ports/business-branding.repository.port.js';

@Injectable()
export class BusinessBrandingReader {
  constructor(
    @Inject(BUSINESS_BRANDING_REPOSITORY)
    private readonly repo: BusinessBrandingRepositoryPort,
  ) {}

  async get(businessId: string): Promise<BrandingView> {
    return toBrandingView(await this.repo.find(businessId));
  }
}
