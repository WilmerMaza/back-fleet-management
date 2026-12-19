/**
 * Emisión de pase Wallet (Apple/Google) con persistencia en wallet_passes.
 */
import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppError, Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { LOYALTY_REPOSITORY, WALLET_PASS_ISSUER } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';
import {
  isAppleWalletConfigured,
  isGoogleWalletConfigured,
} from '../infrastructure/wallet/wallet-env.js';
import { hashAppleAuthToken } from '../infrastructure/wallet/apple-wallet.adapter.js';
import type { WalletPassIssuerPort } from './ports/wallet-pass-issuer.port.js';
import { loadWalletCardSnapshot } from './load-wallet-card-snapshot.js';

@Injectable()
export class IssueWalletPassUseCase {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(WALLET_PASS_ISSUER) private readonly issuer: WalletPassIssuerPort,
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  async execute(input: {
    businessId: string;
    cardId: string;
    actorId: string;
    provider: 'APPLE' | 'GOOGLE';
  }) {
    if (input.provider === 'APPLE' && !isAppleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }
    if (input.provider === 'GOOGLE' && !isGoogleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }

    await this.ensureDesignPublished(input.businessId, input.cardId, input.actorId);
    const snapshot = await loadWalletCardSnapshot(
      this.prisma,
      input.businessId,
      input.cardId,
    );

    const existing = await this.prisma.walletPass.findFirst({
      where: {
        businessId: input.businessId,
        cardId: input.cardId,
        provider: input.provider,
        revokedAt: null,
      },
    });

    const serialNumber =
      existing?.serialNumber ??
      `${input.provider.toLowerCase()}_${input.cardId.replace(/-/g, '').slice(0, 24)}_${randomUUID().slice(0, 8)}`;

    const issued =
      input.provider === 'APPLE'
        ? await this.issuer.issueApple(snapshot, serialNumber)
        : await this.issuer.issueGoogle(snapshot, serialNumber);

    const tokenHash = hashAppleAuthToken(issued.authenticationTokenPlain);
    const now = new Date();

    const pass = existing
      ? await this.prisma.walletPass.update({
          where: { id: existing.id },
          data: {
            serialNumber: issued.serialNumber,
            authenticationTokenHash: tokenHash,
            externalObjectId: issued.externalObjectId,
            installUrl: issued.installUrl.slice(0, 1000),
            syncStatus: 'SYNCED',
            syncError: null,
            passVersion: existing.passVersion + 1,
            lastSyncedAt: now,
          },
        })
      : await this.prisma.walletPass.create({
          data: {
            businessId: input.businessId,
            cardId: input.cardId,
            provider: input.provider,
            serialNumber: issued.serialNumber,
            authenticationTokenHash: tokenHash,
            externalObjectId: issued.externalObjectId,
            installUrl: issued.installUrl.slice(0, 1000),
            syncStatus: 'SYNCED',
            passVersion: 1,
            lastSyncedAt: now,
          },
        });

    return {
      id: pass.id,
      businessId: pass.businessId,
      cardId: pass.cardId,
      provider: pass.provider,
      serialNumber: pass.serialNumber,
      installUrl: pass.installUrl,
      syncStatus: pass.syncStatus,
      syncError: pass.syncError,
      passVersion: pass.passVersion,
      lastSyncedAt: pass.lastSyncedAt?.toISOString() ?? null,
      revokedAt: pass.revokedAt?.toISOString() ?? null,
    };
  }

  /**
   * Primera emisión de un programa nunca publicado: publica el borrador
   * vigente para que la tarjeta quede atada a una versión estable y los
   * guardados posteriores no la cambien sin publicar. No afecta otros pases
   * (no existen todavía).
   */
  private async ensureDesignPublished(businessId: string, cardId: string, actorId: string) {
    const card = await this.prisma.loyaltyCard.findFirst({
      where: { businessId, id: cardId },
      select: { programId: true },
    });
    if (!card) {
      throw Errors.loyaltyCardNotFound();
    }
    const program = await this.repo.findProgram(businessId, card.programId);
    const design = program?.passDesign;
    if (!design || design.publishedRevision !== null) {
      return;
    }
    try {
      await this.repo.publishPassDesign({
        businessId,
        programId: card.programId,
        actorId,
        expectedRevision: design.revision,
      });
    } catch (error) {
      // Otra petición publicó o guardó entre medias: la emisión sigue con lo vigente.
      if (!(error instanceof AppError && error.code === 'LOYALTY_DESIGN_REVISION_CONFLICT')) {
        throw error;
      }
    }
  }
}
