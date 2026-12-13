/**
 * Implementa emisión y sync Apple+Google delegando a adapters concretos.
 */
import { Injectable } from '@nestjs/common';
import type {
  IssuedWalletPass,
  WalletCardSnapshot,
  WalletPassIssuerPort,
} from '../../application/ports/wallet-pass-issuer.port.js';
import type {
  WalletPassSyncPort,
  WalletPassSyncTarget,
} from '../../application/ports/wallet-pass-sync.port.js';
import { AppleWalletAdapter } from './apple-wallet.adapter.js';
import { GoogleWalletAdapter } from './google-wallet.adapter.js';

@Injectable()
export class CompositeWalletService implements WalletPassIssuerPort, WalletPassSyncPort {
  constructor(
    private readonly apple: AppleWalletAdapter,
    private readonly google: GoogleWalletAdapter,
  ) {}

  issueApple(snapshot: WalletCardSnapshot, serialNumber: string): Promise<IssuedWalletPass> {
    return this.apple.issueApple(snapshot, serialNumber);
  }

  issueGoogle(snapshot: WalletCardSnapshot, serialNumber: string): Promise<IssuedWalletPass> {
    return this.google.issueGoogle(snapshot, serialNumber);
  }

  syncApple(snapshot: WalletCardSnapshot, target: WalletPassSyncTarget): Promise<void> {
    return this.apple.syncApple(snapshot, target);
  }

  syncGoogle(snapshot: WalletCardSnapshot, target: WalletPassSyncTarget): Promise<void> {
    return this.google.syncGoogle(snapshot, target);
  }
}
