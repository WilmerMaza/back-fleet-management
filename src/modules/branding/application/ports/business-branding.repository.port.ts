/**
 * Puerto de persistencia de la marca blanca (sin tipos Prisma).
 *
 * `upsert` y `remove` registran la auditoría en la misma transacción.
 */
import type { BrandAssetKind } from '../../domain/brand-asset.js';
import type { BrandingSource } from '../../domain/branding-view.js';

export interface BusinessBrandingWrite {
  displayName: string | null;
  primaryColor: string;
  accentColor: string;
  sidebarColor: string | null;
}

export interface BusinessBrandingRepositoryPort {
  find(businessId: string): Promise<BrandingSource | null>;
  upsert(businessId: string, data: BusinessBrandingWrite, actorId: string): Promise<BrandingSource>;
  /** Marca previa eliminada (para borrar sus archivos) o `null` si no había. */
  remove(businessId: string, actorId: string): Promise<BrandingSource | null>;
  /**
   * Fija o quita (`url = null`) un archivo de marca. Sin marca propia, crea
   * una con los colores KONTI. Devuelve la URL anterior para descartarla.
   */
  setAsset(
    businessId: string,
    kind: BrandAssetKind,
    url: string | null,
    actorId: string,
  ): Promise<{ saved: BrandingSource | null; previousUrl: string | null }>;
}
