/**
 * Guarda (upsert) la marca blanca del negocio activo.
 *
 * Normaliza colores a `#RRGGBB`, exige contraste AA y deja vacío → `null` en
 * el nombre visible. Logo e isotipo no se editan aquí (flujo de subida).
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { BUSINESS_BRANDING_REPOSITORY } from '../branding.tokens.js';
import {
  KONTI_SIDEBAR_COLOR,
  brandContrastIssues,
  normalizeHexColor,
} from '../domain/brand-colors.js';
import { toBrandingView, type BrandingView } from '../domain/branding-view.js';
import type { BusinessBrandingRepositoryPort } from './ports/business-branding.repository.port.js';

export interface UpdateBusinessBrandingInput {
  businessId: string;
  actorId: string;
  displayName?: string | null;
  primaryColor: string;
  accentColor: string;
  sidebarColor?: string | null;
}

const DISPLAY_NAME_MAX = 60;

@Injectable()
export class UpdateBusinessBrandingUseCase {
  constructor(
    @Inject(BUSINESS_BRANDING_REPOSITORY)
    private readonly repo: BusinessBrandingRepositoryPort,
  ) {}

  async execute(input: UpdateBusinessBrandingInput): Promise<BrandingView> {
    const primaryColor = normalizeHexColor(input.primaryColor);
    const accentColor = normalizeHexColor(input.accentColor);
    const rawSidebar = input.sidebarColor?.trim() || null;
    const sidebarColor = rawSidebar ? normalizeHexColor(rawSidebar) : null;
    if (!primaryColor || !accentColor || (rawSidebar && !sidebarColor)) {
      throw Errors.brandingInvalid('Los colores deben tener formato hexadecimal (#RRGGBB).', {
        field: !primaryColor ? 'primaryColor' : !accentColor ? 'accentColor' : 'sidebarColor',
      });
    }
    const issues = brandContrastIssues(
      primaryColor,
      accentColor,
      sidebarColor ?? KONTI_SIDEBAR_COLOR,
    );
    if (issues.length) {
      throw Errors.brandingLowContrast(issues);
    }

    const displayName = input.displayName?.replace(/\s+/g, ' ').trim() || null;
    if (displayName && displayName.length > DISPLAY_NAME_MAX) {
      throw Errors.brandingInvalid(`El nombre visible admite máximo ${DISPLAY_NAME_MAX} caracteres.`, {
        field: 'displayName',
      });
    }

    const saved = await this.repo.upsert(
      input.businessId,
      { displayName, primaryColor, accentColor, sidebarColor },
      input.actorId,
    );
    return toBrandingView(saved);
  }
}
