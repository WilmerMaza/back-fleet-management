/**
 * Puerto de procesamiento de imágenes de marca (implementación con sharp).
 *
 * Valida el contenido real (no el MIME declarado) y devuelve un PNG
 * redimensionado a la caja del tipo; lanza `BRANDING_ASSET_INVALID`.
 */
import type { BrandAssetKind } from '../../domain/brand-asset.js';

export interface BrandAssetImageProcessorPort {
  normalize(kind: BrandAssetKind, input: Buffer): Promise<Buffer>;
}
