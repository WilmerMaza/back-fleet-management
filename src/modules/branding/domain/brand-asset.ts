/**
 * Reglas de los archivos de marca: logotipo horizontal e isotipo cuadrado.
 *
 * Todo archivo se reprocesa a PNG (los SVG se rasterizan), así que el
 * almacenamiento nunca sirve el archivo original del usuario.
 */
export const BRAND_ASSET_KINDS = ['logo', 'symbol'] as const;
export type BrandAssetKind = (typeof BRAND_ASSET_KINDS)[number];

export const BRAND_ASSET_MAX_BYTES = 512 * 1024;
export const BRAND_ASSET_MIN_SIDE = 32;
export const BRAND_ASSET_INPUT_FORMATS = ['png', 'jpeg', 'webp', 'svg'] as const;

/** Caja de salida: logo para encabezados y portal; isotipo para menú y favicon. */
export const BRAND_ASSET_OUTPUT: Record<BrandAssetKind, { width: number; height: number }> = {
  logo: { width: 640, height: 160 },
  symbol: { width: 256, height: 256 },
};

export function isBrandAssetKind(value: string): value is BrandAssetKind {
  return (BRAND_ASSET_KINDS as readonly string[]).includes(value);
}

export function brandAssetKey(businessId: string, kind: BrandAssetKind, id: string): string {
  return `businesses/${businessId}/branding/${kind}-${id}.png`;
}

/**
 * SVG sin referencias externas ni entidades: el rasterizador no debe ir a
 * buscar recursos (red o disco) mientras procesa el archivo.
 */
export function svgHasExternalReferences(svg: string): boolean {
  return (
    /<!ENTITY|<!DOCTYPE/i.test(svg) ||
    /<script/i.test(svg) ||
    /(?:xlink:)?href\s*=\s*["'](?!#|data:image\/)/i.test(svg) ||
    /url\(\s*["']?(?!#|data:image\/)/i.test(svg)
  );
}
