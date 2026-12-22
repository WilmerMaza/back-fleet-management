/**
 * Construcción de .pkpass (storeCard) con passkit-generator.
 *
 * Estructura real de un storeCard: logo + `logoText` arriba a la izquierda,
 * `headerFields` arriba a la derecha, `strip` debajo (aquí los sellos) y
 * `secondary`/`auxiliary` bajo el strip. Los `primaryFields` se dibujan
 * encima del strip, por eso van vacíos: el progreso vive en el header.
 *
 * Colores: `backgroundColor` fondo, `foregroundColor` valores, `labelColor`
 * etiquetas. Las imágenes salen de la marca del negocio (`PassBrandImages`).
 *
 * El QR lleva la cédula / NIT normalizado (lo lee la cabina); el texto bajo
 * el QR va enmascarado para no exponer el documento en pantalla.
 */
import { Injectable } from '@nestjs/common';
import { PKPass } from 'passkit-generator';
import { Errors } from '../../../../shared/common/app-error.js';
import type { WalletCardSnapshot } from '../../application/ports/wallet-pass-issuer.port.js';
import { maskCustomerDocument } from '../../domain/card-scan-code.js';
import { PassBrandImages } from './pass-brand-images.js';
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
  constructor(private readonly brandImages: PassBrandImages) {}

  async buildPkpass(input: ApplePassBuildInput): Promise<Buffer> {
    if (!isAppleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }

    const { snapshot, serialNumber, authenticationToken } = input;
    const design = snapshot.design;
    const images = await this.brandImages.appleImages(design, {
      visitsInCycle: snapshot.visitsInCycle,
      visitsRequired: snapshot.visitsRequired,
    });

    const pass = new PKPass(
      images,
      {
        wwdr: appleWwdrCertPem(),
        signerCert: applePassCertPem(),
        signerKey: applePassKeyPem(),
      },
      {
        serialNumber,
        passTypeIdentifier: applePassTypeId(),
        teamIdentifier: appleTeamId(),
        organizationName: design.organizationName,
        description: snapshot.programName,
        logoText: design.headerText || snapshot.programName,
        foregroundColor: this.toRgb(design.foregroundColor),
        backgroundColor: this.toRgb(design.backgroundColor),
        labelColor: this.toRgb(design.labelColor),
        webServiceURL: `${apiPublicBaseUrl()}/api/v1/wallet/apple/v1`,
        authenticationToken,
      },
    );

    pass.type = 'storeCard';
    if (snapshot.customerScanCode) {
      pass.setBarcodes({
        message: snapshot.customerScanCode,
        format: 'PKBarcodeFormatQR',
        messageEncoding: 'iso-8859-1',
        altText: maskCustomerDocument(snapshot.customerScanCode),
      });
    }

    pass.headerFields.push({
      key: 'progress',
      label: 'VISITAS',
      value: `${snapshot.visitsInCycle} / ${snapshot.visitsRequired}`,
    });
    pass.secondaryFields.push({
      key: 'reward',
      label: 'RECOMPENSA',
      value: snapshot.rewardTitle || (snapshot.visitsNeeded === 0 ? 'Lista' : '—'),
    });
    pass.secondaryFields.push({
      key: 'needed',
      label: 'FALTAN',
      value: String(snapshot.visitsNeeded),
      textAlignment: 'PKTextAlignmentRight',
    });
    pass.auxiliaryFields.push({
      key: 'customer',
      label: 'CLIENTE',
      value: snapshot.customerLabel.slice(0, 40),
    });
    pass.backFields.push({
      key: 'cycle',
      label: 'CICLO',
      value: String(snapshot.currentCycle),
    });
    if (design.secondaryText) {
      pass.backFields.push({
        key: 'note',
        label: 'NOTA',
        value: design.secondaryText,
      });
    }
    pass.backFields.push({
      key: 'business',
      label: 'NEGOCIO',
      value: design.organizationName,
    });

    return pass.getAsBuffer();
  }

  /** Acepta #RGB, #RRGGBB o rgb(...) y normaliza a rgb(r, g, b) PassKit. */
  private toRgb(color: string): string {
    const raw = color.trim();
    if (raw.startsWith('rgb')) {
      return raw;
    }
    let hex = raw.replace('#', '');
    if (/^[0-9a-fA-F]{3}$/.test(hex)) {
      hex = hex.split('').map((c) => c + c).join('');
    }
    if (/^[0-9a-fA-F]{6}$/.test(hex)) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      return `rgb(${r}, ${g}, ${b})`;
    }
    return 'rgb(15, 91, 91)';
  }
}
