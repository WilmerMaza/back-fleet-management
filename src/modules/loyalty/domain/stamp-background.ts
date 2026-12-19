/**
 * Reglas de la imagen de fondo del hero de sellos (Google Wallet).
 *
 * La foto se recorta a la medida oficial del hero y se guarda como JPEG;
 * el almacenamiento nunca sirve el archivo original. Solo formatos raster:
 * una foto de fondo no necesita SVG y así no se rasterizan archivos ajenos.
 */
export const STAMP_BACKGROUND_MAX_BYTES = 2 * 1024 * 1024;
export const STAMP_BACKGROUND_MIN_SIDE = 320;
export const STAMP_BACKGROUND_INPUT_FORMATS = ['png', 'jpeg', 'webp'] as const;

/** Opacidad del velo del color de fondo sobre la foto: mantiene legibles los sellos vacíos. */
export const STAMP_BACKGROUND_SCRIM_OPACITY = 0.45;

export function stampBackgroundKey(businessId: string, programId: string, id: string): string {
  return `businesses/${businessId}/loyalty/${programId}/stamp-background-${id}.jpg`;
}
