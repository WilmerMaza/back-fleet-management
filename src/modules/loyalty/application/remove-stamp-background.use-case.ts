/**
 * Quita la foto de fondo del borrador: la vista previa vuelve al color sólido.
 *
 * Primero se limpia la URL en base de datos y luego se descarta el archivo,
 * salvo que la versión publicada lo siga usando (las tarjetas emitidas no
 * cambian hasta publicar).
 */
import { Inject, Injectable } from '@nestjs/common';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type {
  LoyaltyPassDesignRecord,
  LoyaltyRepositoryPort,
} from './ports/loyalty.repository.port.js';
import { StampBackgroundFiles } from './stamp-background-files.js';

@Injectable()
export class RemoveLoyaltyStampBackgroundUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
    private readonly files: StampBackgroundFiles,
  ) {}

  async execute(input: { businessId: string; programId: string }): Promise<LoyaltyPassDesignRecord> {
    const result = await this.repo.setPassDesignStripUrl(input.businessId, input.programId, null);
    await this.files.discardUnlessPublished(result.previousUrl, result.saved);
    return result.saved;
  }
}
