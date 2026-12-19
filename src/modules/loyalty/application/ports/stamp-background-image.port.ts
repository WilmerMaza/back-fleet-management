/**
 * Procesa la foto de fondo del hero de sellos (recorte + recompresión).
 */
export interface StampBackgroundImagePort {
  /** Valida el archivo y lo devuelve como JPEG del tamaño del hero. */
  normalize(input: Buffer): Promise<Buffer>;
}
