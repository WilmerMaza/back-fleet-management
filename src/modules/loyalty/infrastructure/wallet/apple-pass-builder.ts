/**
 * Construcción de .pkpass (storeCard) con passkit-generator.
 */
import { Injectable } from '@nestjs/common';
import { PKPass } from 'passkit-generator';
import { Errors } from '../../../../shared/common/app-error.js';
import type { WalletCardSnapshot } from '../../application/ports/wallet-pass-issuer.port.js';
import {
  apiPublicBaseUrl,
  applePassCertPem,
  applePassKeyPem,
  applePassTypeId,
  appleTeamId,
  appleWwdrCertPem,
  isAppleWalletConfigured,
} from './wallet-env.js';

export interface ApplePassBuildInput {
  snapshot: WalletCardSnapshot;
  serialNumber: string;
  authenticationToken: string;
}

@Injectable()
export class ApplePassBuilder {
  async buildPkpass(input: ApplePassBuildInput): Promise<Buffer> {
    if (!isAppleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }

    const { snapshot, serialNumber, authenticationToken } = input;
    const org =
      snapshot.design?.organizationName || snapshot.businessName || 'KONTI';
    const bg = snapshot.design?.backgroundColor || 'rgb(15, 91, 91)';
    const fg = snapshot.design?.foregroundColor || 'rgb(255, 255, 255)';
    const label = snapshot.design?.labelColor || 'rgb(25, 195, 177)';

    // PNG 1×1 mínimo requerido por PassKit (icon).
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );

    const pass = new PKPass(
      {
        'icon.png': tinyPng,
        'paula.r@example.org': tinyPng,
        'logo.png': tinyPng,
        'david.c@example.com': tinyPng,
      },
      {
        wwdr: appleWwdrCertPem(),
        signerCert: applePassCertPem(),
        signerKey: applePassKeyPem(),
      },
      {
        serialNumber,
        passTypeIdentifier: applePassTypeId(),
        teamIdentifier: appleTeamId(),
        organizationName: org,
        description: snapshot.programName,
        logoText: snapshot.design?.headerText || snapshot.programName,
        foregroundColor: this.toRgb(fg),
        backgroundColor: this.toRgb(bg),
        labelColor: this.toRgb(label),
        webServiceURL: `${apiPublicBaseUrl()}/api/v1/wallet/apple/v1`,
        authenticationToken,
      },
    );

    pass.type = 'storeCard';
    pass.setBarcodes({
      message: snapshot.cardId,
      format: 'PKBarcodeFormatQR',
      messageEncoding: 'iso-8859-1',
      altText: snapshot.programName,
    });

    pass.primaryFields.push({
      key: 'progress',
      label: 'VISITAS',
      value: `${snapshot.visitsInCycle} / ${snapshot.visitsRequired}`,
    });
    pass.secondaryFields.push({
      key: 'cycle',
      label: 'CICLO',
      value: String(snapshot.currentCycle),
    });
    pass.secondaryFields.push({
      key: 'needed',
      label: 'FALTAN',
      value: String(snapshot.visitsNeeded),
    });
    pass.auxiliaryFields.push({
      key: 'customer',
      label: 'CLIENTE',
      value: snapshot.customerLabel.slice(0, 40),
    });
    if (snapshot.rewardTitle) {
      pass.backFields.push({
        key: 'reward',
        label: 'RECOMPENSA',
        value: snapshot.rewardTitle,
      });
    }
    if (snapshot.design?.secondaryText) {
      pass.backFields.push({
        key: 'note',
        label: 'NOTA',
        value: snapshot.design.secondaryText,
      });
    }

    return pass.getAsBuffer();
  }

  /** Acepta #RRGGBB o rgb(...) y normaliza a rgb(r, g, b) PassKit. */
  private toRgb(color: string): string {
    const raw = color.trim();
    if (raw.startsWith('rgb')) {
      return raw;
    }
    const hex = raw.replace('#', '');
    if (/^[0-9a-fA-F]{6}$/.test(hex)) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      return `rgb(${r}, ${g}, ${b})`;
    }
    return 'rgb(15, 91, 91)';
  }
}
