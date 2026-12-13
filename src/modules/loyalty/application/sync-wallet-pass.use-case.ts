/**
 * Reintento manual o sync post-visita de un pase Wallet.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { AppLogger } from '../../../shared/logging/app-logger.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { WALLET_PASS_SYNC } from '../loyalty.tokens.js';
import type { WalletPassSyncPort } from './ports/wallet-pass-sync.port.js';
import { loadWalletCardSnapshot } from './load-wallet-card-snapshot.js';

@Injectable()
export class SyncWalletPassUseCase {
  private readonly logger = new AppLogger();

  constructor(
    private readonly prisma: PrismaService,
    @Inject(WALLET_PASS_SYNC) private readonly sync: WalletPassSyncPort,
  ) {}

  async execute(input: { businessId: string; passId: string }) {
    const pass = await this.prisma.walletPass.findFirst({
      where: { businessId: input.businessId, id: input.passId },
    });
    if (!pass || pass.revokedAt) {
      throw Errors.loyaltyWalletPassNotFound();
    }

    const snapshot = await loadWalletCardSnapshot(
      this.prisma,
      input.businessId,
      pass.cardId,
    );
    const target = {
      provider: pass.provider,
      serialNumber: pass.serialNumber,
      externalObjectId: pass.externalObjectId,
      authenticationTokenHash: pass.authenticationTokenHash,
      passVersion: pass.passVersion,
    };

    try {
      if (pass.provider === 'APPLE') {
        await this.sync.syncApple(snapshot, target);
      } else {
        await this.sync.syncGoogle(snapshot, target);
      }
      const updated = await this.prisma.walletPass.update({
        where: { id: pass.id },
        data: {
          syncStatus: 'SYNCED',
          syncError: null,
          passVersion: pass.passVersion + 1,
          lastSyncedAt: new Date(),
          // Refrescar installUrl Google (JWT) en re-sync no es obligatorio;
          // Apple download URL conserva token en installUrl existente.
        },
      });
      return {
        id: updated.id,
        syncStatus: updated.syncStatus,
        syncError: updated.syncError,
        passVersion: updated.passVersion,
        lastSyncedAt: updated.lastSyncedAt?.toISOString() ?? null,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message.slice(0, 500) : 'Sync fallido';
      this.logger.warn('wallet_sync_failed', {
        passId: pass.id,
        provider: pass.provider,
        message,
      });
      const updated = await this.prisma.walletPass.update({
        where: { id: pass.id },
        data: {
          syncStatus: 'FAILED',
          syncError: message,
        },
      });
      return {
        id: updated.id,
        syncStatus: updated.syncStatus,
        syncError: updated.syncError,
        passVersion: updated.passVersion,
        lastSyncedAt: updated.lastSyncedAt?.toISOString() ?? null,
      };
    }
  }

  /** Best-effort: sincroniza todos los pases activos de una tarjeta tras visita. */
  async syncAllForCard(businessId: string, cardId: string): Promise<void> {
    const passes = await this.prisma.walletPass.findMany({
      where: { businessId, cardId, revokedAt: null },
    });
    for (const pass of passes) {
      try {
        await this.execute({ businessId, passId: pass.id });
      } catch (err) {
        this.logger.warn('wallet_sync_card_pass_failed', {
          passId: pass.id,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }
}
