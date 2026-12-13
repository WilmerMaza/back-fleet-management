/**
 * Adapter Apple Wallet: emisión (installUrl de descarga) + sync (bump versión / APNs best-effort).
 */
import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { Errors } from '../../../../shared/common/app-error.js';
import { AppLogger } from '../../../../shared/logging/app-logger.js';
import { PrismaService } from '../../../../shared/database/prisma.service.js';
import type {
  IssuedWalletPass,
  WalletCardSnapshot,
  WalletPassIssuerPort,
} from '../../application/ports/wallet-pass-issuer.port.js';
import type {
  WalletPassSyncPort,
  WalletPassSyncTarget,
} from '../../application/ports/wallet-pass-sync.port.js';
import {
  apiPublicBaseUrl,
  appleApnsKeyId,
  appleApnsKeyP8,
  appleApnsTeamId,
  isAppleWalletConfigured,
} from './wallet-env.js';

@Injectable()
export class AppleWalletAdapter implements Pick<WalletPassIssuerPort, 'issueApple'>, Pick<WalletPassSyncPort, 'syncApple'> {
  private readonly logger = new AppLogger();

  constructor(private readonly prisma: PrismaService) {}

  async issueApple(
    snapshot: WalletCardSnapshot,
    serialNumber: string,
  ): Promise<IssuedWalletPass> {
    if (!isAppleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }
    const authenticationTokenPlain = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
    // installUrl apunta a descarga firmada por token (contenido del QR Add-to-Wallet).
    const installUrl = `${apiPublicBaseUrl()}/api/v1/wallet/apple/download/${encodeURIComponent(serialNumber)}?t=${encodeURIComponent(authenticationTokenPlain)}`;

    return {
      serialNumber,
      installUrl,
      externalObjectId: null,
      authenticationTokenPlain,
    };
  }

  async syncApple(snapshot: WalletCardSnapshot, target: WalletPassSyncTarget): Promise<void> {
    if (!isAppleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }
    // El .pkpass se regenera en descarga / getPass. Aquí solo intentamos push APNs.
    await this.pushApnsForSerial(snapshot.businessId, target.serialNumber);
    void snapshot;
  }

  private async pushApnsForSerial(businessId: string, serialNumber: string): Promise<void> {
    const key = appleApnsKeyP8();
    const keyId = appleApnsKeyId();
    const teamId = appleApnsTeamId();
    if (!key || !keyId || !teamId) {
      this.logger.info('apple_apns_skip_missing_credentials', { serialNumber });
      return;
    }

    const pass = await this.prisma.walletPass.findFirst({
      where: { businessId, provider: 'APPLE', serialNumber, revokedAt: null },
      include: {
        registrations: {
          include: { device: true },
        },
      },
    });
    if (!pass?.registrations.length) {
      return;
    }

    // Push mínimo: registrar intento; implementación completa de HTTP/2 APNs
    // requiere endpoint y JWT ES256 — se deja best-effort documentado.
    this.logger.info('apple_apns_notify_pending', {
      serialNumber,
      devices: pass.registrations.length,
    });
  }
}

export function hashAppleAuthToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i += 1) {
    out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return out === 0;
}
