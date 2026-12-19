/**
 * Descarte de fotos de fondo del hero en el almacenamiento.
 *
 * Best-effort: la base de datos ya quedó consistente cuando se llama, así que
 * un fallo del almacenamiento solo deja un objeto huérfano y se registra.
 * Las URLs que no son de nuestro bucket (datos antiguos) se ignoran.
 */
import { Inject, Injectable } from '@nestjs/common';
import { AppLogger } from '../../../shared/logging/app-logger.js';
import { FILE_STORAGE, type FileStoragePort } from '../../../shared/storage/file-storage.port.js';

@Injectable()
export class StampBackgroundFiles {
  constructor(
    @Inject(FILE_STORAGE) private readonly storage: FileStoragePort,
    private readonly logger: AppLogger,
  ) {}

  /** Descarta `url` salvo que el borrador o la versión publicada la usen. */
  async discardUnlessPublished(
    url: string | null | undefined,
    design: { stripUrl: string | null; published: { stripUrl: string | null } | null },
  ): Promise<void> {
    if (!url || url === design.stripUrl || url === design.published?.stripUrl) {
      return;
    }
    await this.discard(url);
  }

  async discard(url: string | null | undefined): Promise<void> {
    const key = url ? this.storage.keyFromUrl(url) : null;
    if (!key) {
      return;
    }
    try {
      await this.storage.delete(key);
    } catch (error) {
      this.logger.warn('loyalty_stamp_background_delete_failed', {
        key,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
