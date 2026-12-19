/**
 * Quita la foto de fondo del hero de sellos: el hero vuelve al color sólido.
 *
 * Primero se limpia la URL en base de datos y luego se descarta el archivo,
 * así un fallo del almacenamiento nunca deja el pase apuntando a nada.
 */
import { Inject, Injectable } from '@nestjs/common';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type {
  LoyaltyPassDesignRecord,
  LoyaltyRepositoryPort,
} from './ports/loyalty.repository.port.js';
import { RefreshProgramWalletPasses } from './refresh-program-wallet-passes.js';
import { StampBackgroundFiles } from './stamp-background-files.js';

@Injectable()
export class RemoveLoyaltyStampBackgroundUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
    private readonly files: StampBackgroundFiles,
    private readonly walletRefresh: RefreshProgramWalletPasses,
  ) {}

  async execute(input: { businessId: string; programId: string }): Promise<LoyaltyPassDesignRecord> {
    const result = await this.repo.setPassDesignStripUrl(input.businessId, input.programId, null);
    await this.files.discard(result.previousUrl);
    if (result.previousUrl) {
      this.walletRefresh.schedule(input.businessId, input.programId);
    }
    return result.saved;
  }
}
