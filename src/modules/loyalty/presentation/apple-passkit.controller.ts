/**
 * Descarga inicial .pkpass + web services PassKit (mínimo viable).
 *
 * Auth descarga: query `t` = authenticationToken.
 * Auth web service: `Authorization: ApplePass <token>`.
 */
import {
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { createHash } from 'node:crypto';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { loadWalletCardSnapshot } from '../application/load-wallet-card-snapshot.js';
import { ApplePassBuilder } from '../infrastructure/wallet/apple-pass-builder.js';
import {
  hashAppleAuthToken,
  timingSafeEqualHex,
} from '../infrastructure/wallet/apple-wallet.adapter.js';
import { applePassTypeId, isAppleWalletConfigured } from '../infrastructure/wallet/wallet-env.js';

@Controller()
export class ApplePassKitController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly builder: ApplePassBuilder,
  ) {}

  /** Descarga Add-to-Wallet (QR apunta aquí). */
  @Get('wallet/apple/download/:serialNumber')
  async download(
    @Param('serialNumber') serialNumber: string,
    @Query('t') token: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!isAppleWalletConfigured()) {
      throw Errors.loyaltyWalletNotConfigured();
    }
    if (!token) {
      throw Errors.unauthorized();
    }
    const pass = await this.prisma.walletPass.findFirst({
      where: {
        provider: 'APPLE',
        serialNumber: decodeURIComponent(serialNumber),
        revokedAt: null,
      },
    });
    if (!pass) {
      throw Errors.loyaltyWalletPassNotFound();
    }
    const hash = hashAppleAuthToken(token);
    if (!timingSafeEqualHex(hash, pass.authenticationTokenHash)) {
      throw Errors.unauthorized();
    }

    const snapshot = await loadWalletCardSnapshot(
      this.prisma,
      pass.businessId,
      pass.cardId,
    );
    const buffer = await this.builder.buildPkpass({
      snapshot,
      serialNumber: pass.serialNumber,
      authenticationToken: token,
    });
    res.setHeader('Content-Type', 'application/vnd.apple.pkpass');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="konti-${pass.serialNumber}.pkpass"`,
    );
    res.setHeader('Last-Modified', (pass.updatedAt ?? pass.createdAt).toUTCString());
    return new StreamableFile(buffer);
  }

  @Post('wallet/apple/v1/devices/:deviceLibraryIdentifier/registrations/:passTypeId/:serialNumber')
  async registerDevice(
    @Param('deviceLibraryIdentifier') deviceLibraryIdentifier: string,
    @Param('passTypeId') passTypeId: string,
    @Param('serialNumber') serialNumber: string,
    @Headers('authorization') authorization: string | undefined,
    @Req() req: Request,
  ) {
    this.assertPassType(passTypeId);
    const pass = await this.requirePassWithAuth(serialNumber, authorization);
    const pushToken =
      typeof (req.body as { pushToken?: string })?.pushToken === 'string'
        ? (req.body as { pushToken: string }).pushToken.slice(0, 500)
        : '';
    if (!pushToken) {
      throw Errors.loyaltyInvalid('pushToken requerido.');
    }

    const device = await this.prisma.walletDevice.upsert({
      where: {
        businessId_deviceLibraryIdentifier: {
          businessId: pass.businessId,
          deviceLibraryIdentifier,
        },
      },
      create: {
        businessId: pass.businessId,
        deviceLibraryIdentifier,
        pushTokenEncrypted: pushToken,
      },
      update: { pushTokenEncrypted: pushToken },
    });

    await this.prisma.walletRegistration.upsert({
      where: {
        businessId_passId_deviceId: {
          businessId: pass.businessId,
          passId: pass.id,
          deviceId: device.id,
        },
      },
      create: {
        businessId: pass.businessId,
        passId: pass.id,
        deviceId: device.id,
      },
      update: {},
    });

    return { ok: true };
  }

  @Delete('wallet/apple/v1/devices/:deviceLibraryIdentifier/registrations/:passTypeId/:serialNumber')
  async unregisterDevice(
    @Param('deviceLibraryIdentifier') deviceLibraryIdentifier: string,
    @Param('passTypeId') passTypeId: string,
    @Param('serialNumber') serialNumber: string,
    @Headers('authorization') authorization: string | undefined,
  ) {
    this.assertPassType(passTypeId);
    const pass = await this.requirePassWithAuth(serialNumber, authorization);
    const device = await this.prisma.walletDevice.findFirst({
      where: { businessId: pass.businessId, deviceLibraryIdentifier },
    });
    if (device) {
      await this.prisma.walletRegistration.deleteMany({
        where: {
          businessId: pass.businessId,
          passId: pass.id,
          deviceId: device.id,
        },
      });
    }
    return { ok: true };
  }

  @Get('wallet/apple/v1/devices/:deviceLibraryIdentifier/registrations/:passTypeId')
  async listSerials(
    @Param('deviceLibraryIdentifier') deviceLibraryIdentifier: string,
    @Param('passTypeId') passTypeId: string,
    @Query('passesUpdatedSince') passesUpdatedSince: string | undefined,
  ) {
    this.assertPassType(passTypeId);
    const device = await this.prisma.walletDevice.findFirst({
      where: { deviceLibraryIdentifier },
      include: {
        registrations: {
          include: { pass: true },
        },
      },
    });
    if (!device) {
      throw Errors.loyaltyWalletPassNotFound();
    }
    const since = passesUpdatedSince ? new Date(passesUpdatedSince) : null;
    const serialNumbers = device.registrations
      .filter((r) => r.pass.provider === 'APPLE' && !r.pass.revokedAt)
      .filter((r) => !since || r.pass.updatedAt > since)
      .map((r) => r.pass.serialNumber);

    return {
      lastUpdated: new Date().toISOString(),
      serialNumbers,
    };
  }

  @Get('wallet/apple/v1/passes/:passTypeId/:serialNumber')
  async getLatestPass(
    @Param('passTypeId') passTypeId: string,
    @Param('serialNumber') serialNumber: string,
    @Headers('authorization') authorization: string | undefined,
    @Headers('if-modified-since') ifModifiedSince: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.assertPassType(passTypeId);
    const token = this.parseApplePassAuth(authorization);
    const pass = await this.prisma.walletPass.findFirst({
      where: { provider: 'APPLE', serialNumber, revokedAt: null },
    });
    if (!pass) {
      throw Errors.loyaltyWalletPassNotFound();
    }
    const hash = hashAppleAuthToken(token);
    if (!timingSafeEqualHex(hash, pass.authenticationTokenHash)) {
      throw Errors.unauthorized();
    }
    if (ifModifiedSince) {
      const since = new Date(ifModifiedSince);
      if (!Number.isNaN(since.getTime()) && pass.updatedAt <= since) {
        res.status(304);
        return;
      }
    }

    const snapshot = await loadWalletCardSnapshot(
      this.prisma,
      pass.businessId,
      pass.cardId,
    );
    const buffer = await this.builder.buildPkpass({
      snapshot,
      serialNumber: pass.serialNumber,
      authenticationToken: token,
    });
    res.setHeader('Content-Type', 'application/vnd.apple.pkpass');
    res.setHeader('Last-Modified', pass.updatedAt.toUTCString());
    return new StreamableFile(buffer);
  }

  @Post('wallet/apple/v1/log')
  log(@Req() req: Request) {
    void req.body;
    return { ok: true };
  }

  private assertPassType(passTypeId: string): void {
    if (passTypeId !== applePassTypeId()) {
      throw Errors.loyaltyInvalid('passTypeIdentifier no coincide.');
    }
  }

  private parseApplePassAuth(authorization: string | undefined): string {
    if (!authorization?.startsWith('ApplePass ')) {
      throw Errors.unauthorized();
    }
    const token = authorization.slice('ApplePass '.length).trim();
    if (!token) {
      throw Errors.unauthorized();
    }
    return token;
  }

  private async requirePassWithAuth(
    serialNumber: string,
    authorization: string | undefined,
  ) {
    const token = this.parseApplePassAuth(authorization);
    const pass = await this.prisma.walletPass.findFirst({
      where: { provider: 'APPLE', serialNumber, revokedAt: null },
    });
    if (!pass) {
      throw Errors.loyaltyWalletPassNotFound();
    }
    const hash = createHash('sha256').update(token).digest('hex');
    if (!timingSafeEqualHex(hash, pass.authenticationTokenHash)) {
      throw Errors.unauthorized();
    }
    return pass;
  }
}
