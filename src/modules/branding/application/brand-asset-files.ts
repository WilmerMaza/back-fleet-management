/**
 * Descarte de archivos de marca en el almacenamiento.
 *
 * Best-effort: la base de datos ya quedó consistente cuando se llama, así que
 * un fallo del almacenamiento solo deja un objeto huérfano y se registra.
 */
import { Inject, Injectable } from '@nestjs/common';
import { AppLogger } from '../../../shared/logging/app-logger.js';
import { FILE_STORAGE, type FileStoragePort } from '../../../shared/storage/file-storage.port.js';

@Injectable()
export class BrandAssetFiles {
  constructor(
    @Inject(FILE_STORAGE) private readonly storage: FileStoragePort,
    private readonly logger: AppLogger,
  ) {}

  async discard(...urls: (string | null | undefined)[]): Promise<void> {
    await Promise.all(
      urls.map(async (url) => {
        const key = url ? this.storage.keyFromUrl(url) : null;
        if (!key) {
          return;
        }
        try {
          await this.storage.delete(key);
        } catch (error) {
          this.logger.warn('Brand asset could not be deleted from storage', {
            key,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }),
    );
  }
}
