/**
 * Puerto de almacenamiento de archivos (objetos públicos por URL).
 *
 * Lo implementa el adaptador R2; los módulos solo conocen claves y URLs.
 * Pensado para logos de marca y, después, evidencias y documentos.
 */
export interface StoredFile {
  key: string;
  url: string;
}

export interface PutFileInput {
  key: string;
  body: Buffer;
  contentType: string;
  /** Por defecto inmutable: las claves llevan un identificador único. */
  cacheControl?: string;
}

export interface FileStoragePort {
  put(input: PutFileInput): Promise<StoredFile>;
  delete(key: string): Promise<void>;
  /** Clave del objeto si la URL pertenece a este almacenamiento; si no, `null`. */
  keyFromUrl(url: string): string | null;
}

export const FILE_STORAGE = Symbol('FILE_STORAGE');
