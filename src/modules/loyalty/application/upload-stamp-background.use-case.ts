/**
 * Sube la foto de fondo del hero de sellos de un programa.
 *
 * Flujo: validar tamaño → recortar a la medida del hero (puerto de imágenes)
 * → guardar con clave única → registrar la URL → descartar la foto anterior
 * → refrescar los pases Wallet. Si la base de datos falla, se borra el objeto
 * recién subido para no dejar huérfanos.
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { FILE_STORAGE, type FileStoragePort } from '../../../shared/storage/file-storage.port.js';
import {
  STAMP_BACKGROUND_MAX_BYTES,
  stampBackgroundKey,
} from '../domain/stamp-background.js';
import { LOYALTY_REPOSITORY, STAMP_BACKGROUND_IMAGE } from '../loyalty.tokens.js';
import type {
  LoyaltyPassDesignRecord,
  LoyaltyRepositoryPort,
} from './ports/loyalty.repository.port.js';
import type { StampBackgroundImagePort } from './ports/stamp-background-image.port.js';
import { RefreshProgramWalletPasses } from './refresh-program-wallet-passes.js';
import { StampBackgroundFiles } from './stamp-background-files.js';

export interface UploadStampBackgroundInput {
  businessId: string;
  programId: string;
  file: Buffer | undefined;
}

@Injectable()
export class UploadLoyaltyStampBackgroundUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
    @Inject(STAMP_BACKGROUND_IMAGE) private readonly images: StampBackgroundImagePort,
    @Inject(FILE_STORAGE) private readonly storage: FileStoragePort,
    private readonly files: StampBackgroundFiles,
    private readonly walletRefresh: RefreshProgramWalletPasses,
  ) {}

  async execute(input: UploadStampBackgroundInput): Promise<LoyaltyPassDesignRecord> {
    if (!input.file || input.file.length === 0) {
      throw Errors.loyaltyInvalid('Adjunta una imagen en el campo `file`.');
    }
    if (input.file.length > STAMP_BACKGROUND_MAX_BYTES) {
      throw Errors.loyaltyInvalid('La imagen supera el máximo de 2 MB.');
    }

    const jpeg = await this.images.normalize(input.file);
    const stored = await this.storage.put({
      key: stampBackgroundKey(input.businessId, input.programId, randomUUID()),
      body: jpeg,
      contentType: 'image/jpeg',
    });

    let result: Awaited<ReturnType<LoyaltyRepositoryPort['setPassDesignStripUrl']>>;
    try {
      result = await this.repo.setPassDesignStripUrl(
        input.businessId,
        input.programId,
        stored.url,
      );
    } catch (error) {
      await this.files.discard(stored.url);
      throw error;
    }
    await this.files.discard(result.previousUrl);
    this.walletRefresh.schedule(input.businessId, input.programId);
    return result.saved;
  }
}
