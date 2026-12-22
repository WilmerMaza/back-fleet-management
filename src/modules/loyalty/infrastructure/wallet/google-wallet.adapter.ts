/**
 * Adapter Google Wallet: LoyaltyClass / LoyaltyObject + JWT Save to Wallet.
 *
 * Google Loyalty no tiene grid nativo de sellos: se dibujan en `heroImage`
 * (1032×812) y el contador va en `loyaltyPoints`. El color de texto lo
 * decide Google según `hexBackgroundColor`; no es configurable.
 */
import { Injectable } from '@nestjs/common';
import { createSign, randomUUID } from 'node:crypto';
import { GoogleAuth } from 'google-auth-library';
import { google, type walletobjects_v1 } from 'googleapis';
import { Errors } from '../../../../shared/common/app-error.js';
import { AppLogger } from '../../../../shared/logging/app-logger.js';
import type {
  IssuedWalletPass,
  WalletCardSnapshot,
  WalletPassIssuerPort,
} from '../../application/ports/wallet-pass-issuer.port.js';
import type {
  WalletPassSyncPort,
  WalletPassSyncTarget,
} from '../../application/ports/wallet-pass-sync.port.js';
import { maskCustomerDocument } from '../../domain/card-scan-code.js';
import { buildStampRow } from './loyalty-stamp-row.js';
import { programLogoUrl, stampHeroUrl, stampHeroVersion } from './stamp-hero-url.js';
import {
  googleWalletIssuerId,
  googleWalletLoyaltyClassSuffix,
  googleWalletServiceAccountEmail,
  googleWalletServiceAccountPrivateKey,
  isGoogleWalletConfigured,
} from './wallet-env.js';

@Injectable()
export class GoogleWalletAdapter implements Pick<WalletPassIssuerPort, 'issueGoogle'>, Pick<WalletPassSyncPort, 'syncGoogle'> {
  private readonly logger = new AppLogger();

  async issueGoogle(
    snapshot: WalletCardSnapshot,
    serialNumber: string,
  ): Promise<IssuedWalletPass> {
    if (!isGoogleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }
    const issuerId = googleWalletIssuerId();
    const classId = this.classId(issuerId, snapshot.programId);
    const objectId = this.objectId(issuerId, snapshot.cardId);
    const client = await this.client();

    await this.ensureClass(client, classId, snapshot);
    await this.upsertObject(client, objectId, classId, snapshot);

    const jwt = this.signSaveJwt(objectId);
    const installUrl = `https://pay.google.com/gp/v/save/${jwt}`;
    const authenticationTokenPlain = randomUUID().replace(/-/g, '');

    return {
      serialNumber,
      installUrl,
      externalObjectId: objectId,
      authenticationTokenPlain,
    };
  }

  async syncGoogle(snapshot: WalletCardSnapshot, target: WalletPassSyncTarget): Promise<void> {
    if (!isGoogleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }
    const objectId =
      target.externalObjectId ||
      this.objectId(googleWalletIssuerId(), snapshot.cardId);
    const classId = this.classId(googleWalletIssuerId(), snapshot.programId);
    const client = await this.client();
    await this.ensureClass(client, classId, snapshot);
    await this.upsertObject(client, objectId, classId, snapshot);
  }

  private classId(issuerId: string, programId: string): string {
    const suffix = googleWalletLoyaltyClassSuffix().replace(/[^a-zA-Z0-9_]/g, '_');
    const safeProgram = programId.replace(/-/g, '');
    return `${issuerId}.${suffix}_${safeProgram}`;
  }

  private objectId(issuerId: string, cardId: string): string {
    return `${issuerId}.${cardId.replace(/-/g, '')}`;
  }

  private async client(): Promise<walletobjects_v1.Walletobjects> {
    const auth = new GoogleAuth({
      credentials: {
        client_email: googleWalletServiceAccountEmail(),
        private_key: googleWalletServiceAccountPrivateKey(),
      },
      scopes: ['https://www.googleapis.com/auth/wallet_object.issuer'],
    });
    // googleapis / google-auth-library tipados con versiones distintas en el árbol.
    return google.walletobjects({
      version: 'v1',
      auth: auth as unknown as string,
    });
  }

  private programDisplayName(snapshot: WalletCardSnapshot): string {
    const header = snapshot.design.headerText?.trim();
    return header || snapshot.programName;
  }

  private async ensureClass(
    client: walletobjects_v1.Walletobjects,
    classId: string,
    snapshot: WalletCardSnapshot,
  ): Promise<void> {
    const secondary = snapshot.design.secondaryText?.trim();
    const body: walletobjects_v1.Schema$LoyaltyClass = {
      id: classId,
      issuerName: snapshot.design.organizationName.trim() || snapshot.businessName,
      reviewStatus: 'UNDER_REVIEW',
      programName: this.programDisplayName(snapshot),
      accountNameLabel: 'Cliente',
      // Obligatorio en la clase. 660×660 generado desde el isotipo del
      // negocio (o el sello del programa si no tiene): nunca el de KONTI.
      programLogo: {
        sourceUri: { uri: programLogoUrl(snapshot) },
        contentDescription: {
          defaultValue: {
            language: 'es-ES',
            value: this.programDisplayName(snapshot),
          },
        },
      },
      hexBackgroundColor: snapshot.design.backgroundColor,
      textModulesData: secondary
        ? [
            {
              id: 'program_secondary',
              header: 'Detalle',
              body: secondary,
            },
          ]
        : undefined,
    };

    try {
      await client.loyaltyclass.get({ resourceId: classId });
      await client.loyaltyclass.patch({ resourceId: classId, requestBody: body });
    } catch (err: unknown) {
      const status = (err as { code?: number; response?: { status?: number } })?.code
        ?? (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        await client.loyaltyclass.insert({ requestBody: { ...body, reviewStatus: 'UNDER_REVIEW' } });
        return;
      }
      this.logger.error(
        'google_loyalty_class_failed',
        { classId, message: err instanceof Error ? err.message : String(err) },
        GoogleWalletAdapter.name,
      );
      throw Errors.loyaltyWalletSyncFailed(
        err instanceof Error ? err.message : 'No se pudo crear LoyaltyClass.',
      );
    }
  }

  private async upsertObject(
    client: walletobjects_v1.Walletobjects,
    objectId: string,
    classId: string,
    snapshot: WalletCardSnapshot,
  ): Promise<void> {
    const stamps = buildStampRow(snapshot.visitsInCycle, snapshot.visitsRequired);
    const rewardBalance =
      snapshot.rewardTitle?.trim() ||
      (snapshot.visitsNeeded === 0
        ? 'Listo'
        : `Faltan ${snapshot.visitsNeeded}`);
    const heroVersion = stampHeroVersion(snapshot);
    const heroUri = stampHeroUrl(snapshot.cardId, heroVersion);

    const body: walletobjects_v1.Schema$LoyaltyObject = {
      id: objectId,
      classId,
      state: 'ACTIVE',
      accountName: snapshot.customerLabel.slice(0, 20),
      heroImage: {
        sourceUri: { uri: heroUri },
        contentDescription: {
          defaultValue: {
            language: 'es-ES',
            value: `Sellos ${snapshot.visitsInCycle} de ${snapshot.visitsRequired}`,
          },
        },
      },
      loyaltyPoints: {
        label: 'Sellos',
        balance: {
          string: `${snapshot.visitsInCycle}/${snapshot.visitsRequired}`,
        },
      },
      secondaryLoyaltyPoints: {
        label: 'Premio',
        balance: { string: rewardBalance.slice(0, 20) },
      },
      textModulesData: [
        {
          id: 'stamps',
          header: 'Sellos',
          body: `${stamps.row}\n${stamps.caption}`,
        },
        {
          id: 'progress',
          header: 'Recompensa',
          body: snapshot.rewardTitle
            ? `${snapshot.rewardTitle}. ${stamps.caption}`
            : stamps.caption,
        },
      ],
    };

    // QR con la cédula / NIT para la cabina; el texto visible va enmascarado.
    // `accountId` sigue vacío (el id en grande solo estorba). El tipo del
    // cliente no admite null; la API borra el campo si va en el updateMask.
    const barcode: walletobjects_v1.Schema$Barcode | null = snapshot.customerScanCode
      ? {
          type: 'QR_CODE',
          value: snapshot.customerScanCode,
          alternateText: maskCustomerDocument(snapshot.customerScanCode),
        }
      : null;
    const objectBody = {
      ...body,
      barcode,
      accountId: null,
    } as unknown as walletobjects_v1.Schema$LoyaltyObject;

    try {
      await client.loyaltyobject.get({ resourceId: objectId });
      await client.loyaltyobject.patch({
        resourceId: objectId,
        // El cliente tipado no declara updateMask; la API lo usa como query (y borra accountId).
        updateMask:
          'state,accountId,accountName,heroImage,loyaltyPoints,secondaryLoyaltyPoints,textModulesData,barcode',
        requestBody: objectBody,
      } as walletobjects_v1.Params$Resource$Loyaltyobject$Patch);
    } catch (err: unknown) {
      const status = (err as { code?: number; response?: { status?: number } })?.code
        ?? (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        await client.loyaltyobject.insert({ requestBody: objectBody });
        return;
      }
      this.logger.error(
        'google_loyalty_object_failed',
        { objectId, message: err instanceof Error ? err.message : String(err) },
        GoogleWalletAdapter.name,
      );
      throw Errors.loyaltyWalletSyncFailed(
        err instanceof Error ? err.message : 'No se pudo crear LoyaltyObject.',
      );
    }
  }

  private signSaveJwt(objectId: string): string {
    const header = Buffer.from(
      JSON.stringify({ alg: 'RS256', typ: 'JWT' }),
    ).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        iss: googleWalletServiceAccountEmail(),
        aud: 'google',
        typ: 'savetowallet',
        iat: Math.floor(Date.now() / 1000),
        payload: {
          loyaltyObjects: [{ id: objectId }],
        },
      }),
    ).toString('base64url');
    const data = `${header}.${payload}`;
    const sign = createSign('RSA-SHA256');
    sign.update(data);
    sign.end();
    const signature = sign
      .sign(googleWalletServiceAccountPrivateKey())
      .toString('base64url');
    return `${data}.${signature}`;
  }
}
