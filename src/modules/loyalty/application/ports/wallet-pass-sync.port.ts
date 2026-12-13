/**
 * Actualización síncrona de pases tras visita (best-effort).
 */
import type { WalletCardSnapshot } from './wallet-pass-issuer.port.js';

export interface WalletPassSyncTarget {
  provider: 'APPLE' | 'GOOGLE';
  serialNumber: string;
  externalObjectId: string | null;
  authenticationTokenHash: string;
  passVersion: number;
}

export interface WalletPassSyncPort {
  syncApple(snapshot: WalletCardSnapshot, target: WalletPassSyncTarget): Promise<void>;
  syncGoogle(snapshot: WalletCardSnapshot, target: WalletPassSyncTarget): Promise<void>;
}
