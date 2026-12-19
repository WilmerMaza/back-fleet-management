/**
 * Descarga la foto de fondo del hero desde el almacenamiento propio.
 *
 * Solo acepta URLs de nuestro bucket (`keyFromUrl`): el endpoint del hero es
 * público y no debe convertirse en un proxy hacia URLs arbitrarias. Las
 * claves llevan un UUID y son inmutables, así que la caché en memoria no se
 * invalida; solo se acota en tamaño. Un fallo devuelve `null` y el hero cae
 * al color sólido en vez de romper el pase.
 */
import { Inject, Injectable } from '@nestjs/common';
import { AppLogger } from '../../../../shared/logging/app-logger.js';
import { FILE_STORAGE, type FileStoragePort } from '../../../../shared/storage/file-storage.port.js';
import { STAMP_BACKGROUND_MAX_BYTES } from '../../domain/stamp-background.js';

const CACHE_LIMIT = 24;
const FETCH_TIMEOUT_MS = 4000;

@Injectable()
export class StampBackgroundLoader {
  private readonly cache = new Map<string, Buffer>();

  constructor(
    @Inject(FILE_STORAGE) private readonly storage: FileStoragePort,
    private readonly logger: AppLogger,
  ) {}

  async load(url: string | null | undefined): Promise<Buffer | null> {
    if (!url || !this.storage.keyFromUrl(url)) {
      return null;
    }
    const cached = this.cache.get(url);
    if (cached) {
      return cached;
    }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const body = Buffer.from(await res.arrayBuffer());
      if (body.length === 0 || body.length > STAMP_BACKGROUND_MAX_BYTES) {
        throw new Error(`Tamaño inesperado (${body.length} bytes)`);
      }
      this.remember(url, body);
      return body;
    } catch (error) {
      this.logger.warn('loyalty_stamp_background_unavailable', {
        url,
        message: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  private remember(url: string, body: Buffer): void {
    if (this.cache.size >= CACHE_LIMIT) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) {
        this.cache.delete(oldest);
      }
    }
    this.cache.set(url, body);
  }
}
