/**
 * Vista pública de la marca de un negocio (contrato 27).
 *
 * Sin fila persistida devuelve la marca KONTI con `isDefault: true`. La usan
 * el endpoint de branding, la sesión de cabina (identity) y la del portal,
 * para que las tres respuestas tengan la misma forma.
 */
import {
  KONTI_ACCENT_COLOR,
  KONTI_PRIMARY_COLOR,
  KONTI_SIDEBAR_COLOR,
} from './brand-colors.js';

export interface BrandingSource {
  displayName: string | null;
  primaryColor: string;
  accentColor: string;
  sidebarColor?: string | null;
  logoUrl: string | null;
  symbolUrl: string | null;
  updatedAt: Date;
}

export interface BrandingView {
  displayName: string | null;
  primaryColor: string;
  accentColor: string;
  sidebarColor: string;
  logoUrl: string | null;
  symbolUrl: string | null;
  isDefault: boolean;
  updatedAt: string | null;
}

export function toBrandingView(row: BrandingSource | null | undefined): BrandingView {
  if (!row) {
    return {
      displayName: null,
      primaryColor: KONTI_PRIMARY_COLOR,
      accentColor: KONTI_ACCENT_COLOR,
      sidebarColor: KONTI_SIDEBAR_COLOR,
      logoUrl: null,
      symbolUrl: null,
      isDefault: true,
      updatedAt: null,
    };
  }
  return {
    displayName: row.displayName,
    primaryColor: row.primaryColor,
    accentColor: row.accentColor,
    sidebarColor: row.sidebarColor ?? KONTI_SIDEBAR_COLOR,
    logoUrl: row.logoUrl,
    symbolUrl: row.symbolUrl,
    isDefault: false,
    updatedAt: row.updatedAt.toISOString(),
  };
}
