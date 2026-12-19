/**
 * Refresca en segundo plano los pases Wallet activos de un programa.
 *
 * Lo usan los cambios de diseño (colores, icono, foto de fondo) para que el
 * hero nuevo llegue a los teléfonos sin bloquear la respuesta HTTP. Best
 * effort: un fallo se registra y no revierte el cambio ya guardado.
 */
import { Injectable } from '@nestjs/common';
import { AppLogger } from '../../../shared/logging/app-logger.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { SyncWalletPassUseCase } from './sync-wallet-pass.use-case.js';

const MAX_CARDS_PER_REFRESH = 40;

@Injectable()
export class RefreshProgramWalletPasses {
  private readonly logger = new AppLogger();

  constructor(
    private readonly prisma: PrismaService,
    private readonly walletSync: SyncWalletPassUseCase,
  ) {}

  /** No espera el resultado: devuelve en cuanto agenda el refresco. */
  schedule(businessId: string, programId: string): void {
    void this.run(businessId, programId);
  }

  private async run(businessId: string, programId: string): Promise<void> {
    try {
      const cards = await this.prisma.loyaltyCard.findMany({
        where: { businessId, programId, status: 'ACTIVE' },
        select: { id: true },
        take: MAX_CARDS_PER_REFRESH,
      });
      for (const card of cards) {
        await this.walletSync.syncAllForCard(businessId, card.id);
      }
    } catch (err) {
      this.logger.warn('loyalty_design_wallet_refresh_failed', {
        programId,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
