/**
 * Endpoints cabina de Wallet / QR de registro de tarjeta (no PassKit web service).
 */
import {
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '../../../shared/authorization/auth.guard.js';
import { Permission } from '../../../shared/authorization/permissions.js';
import { RequirePermission } from '../../../shared/authorization/require-permission.decorator.js';
import { CurrentContext } from '../../../shared/tenant/current-context.decorator.js';
import type { RequestContext } from '../../../shared/tenant/request-context.js';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { GetAddToWalletQrUseCase } from '../application/get-add-to-wallet-qr.use-case.js';
import { GetCardRegistrationQrUseCase } from '../application/get-card-registration-qr.use-case.js';
import { IssueWalletPassUseCase } from '../application/issue-wallet-pass.use-case.js';
import { SyncWalletPassUseCase } from '../application/sync-wallet-pass.use-case.js';
import {
  isAppleWalletConfigured,
  isGoogleWalletConfigured,
} from '../infrastructure/wallet/wallet-env.js';

@Controller('businesses/:businessId/loyalty')
@UseGuards(AuthGuard)
export class LoyaltyWalletController {
  constructor(
    private readonly issuePass: IssueWalletPassUseCase,
    private readonly getQr: GetAddToWalletQrUseCase,
    private readonly getRegistrationQr: GetCardRegistrationQrUseCase,
    private readonly syncPassUc: SyncWalletPassUseCase,
    private readonly prisma: PrismaService,
  ) {}

  /** Qué proveedores Wallet están configurados en este entorno. */
  @Get('wallet/status')
  @RequirePermission(Permission.LoyaltyRead)
  walletStatus() {
    return {
      apple: isAppleWalletConfigured(),
      google: isGoogleWalletConfigured(),
    };
  }

  /** Link firmado de ficha digital (misma URL que codifica el QR). */
  @Get('cards/:cardId/registration')
  @RequirePermission(Permission.LoyaltyRead)
  async registrationLink(
    @Param('businessId') businessId: string,
    @Param('cardId') cardId: string,
  ) {
    const { installUrl, exp } = await this.getRegistrationQr.execute({
      businessId,
      cardId,
      format: 'png',
    });
    return {
      installUrl,
      expiresAt: new Date(exp * 1000).toISOString(),
    };
  }

  /** QR para que el cliente registre/abra su ficha digital (sin Apple/Google aún). */
  @Get('cards/:cardId/registration-qr')
  @RequirePermission(Permission.LoyaltyRead)
  async registrationQr(
    @Param('businessId') businessId: string,
    @Param('cardId') cardId: string,
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const fmt = format === 'svg' ? 'svg' : 'png';
    const { image } = await this.getRegistrationQr.execute({
      businessId,
      cardId,
      format: fmt,
    });
    res.setHeader('Content-Type', image.contentType);
    if (typeof image.body === 'string') {
      return image.body;
    }
    return new StreamableFile(image.body);
  }

  @Post('cards/:cardId/wallet/apple')
  @RequirePermission(Permission.LoyaltyWrite)
  async issueApple(
    @Param('businessId') businessId: string,
    @Param('cardId') cardId: string,
    @CurrentContext() ctx: RequestContext,
  ) {
    return this.issuePass.execute({
      businessId,
      cardId,
      actorId: ctx.userId,
      provider: 'APPLE',
    });
  }

  @Post('cards/:cardId/wallet/google')
  @RequirePermission(Permission.LoyaltyWrite)
  async issueGoogle(
    @Param('businessId') businessId: string,
    @Param('cardId') cardId: string,
    @CurrentContext() ctx: RequestContext,
  ) {
    return this.issuePass.execute({
      businessId,
      cardId,
      actorId: ctx.userId,
      provider: 'GOOGLE',
    });
  }

  @Get('wallet-passes/:passId')
  @RequirePermission(Permission.LoyaltyRead)
  async getPass(
    @Param('businessId') businessId: string,
    @Param('passId') passId: string,
  ) {
    const pass = await this.prisma.walletPass.findFirst({
      where: { businessId, id: passId },
    });
    if (!pass) {
      throw Errors.loyaltyWalletPassNotFound();
    }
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

  @Get('wallet-passes/:passId/add-to-wallet-qr')
  @RequirePermission(Permission.LoyaltyRead)
  async addToWalletQr(
    @Param('businessId') businessId: string,
    @Param('passId') passId: string,
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const fmt = format === 'svg' ? 'svg' : 'png';
    const image = await this.getQr.execute({
      businessId,
      passId,
      format: fmt,
    });
    res.setHeader('Content-Type', image.contentType);
    if (typeof image.body === 'string') {
      return image.body;
    }
    return new StreamableFile(image.body);
  }

  @Post('wallet-passes/:passId/sync')
  @RequirePermission(Permission.LoyaltyWrite)
  @Header('Content-Type', 'application/json')
  async syncPass(
    @Param('businessId') businessId: string,
    @Param('passId') passId: string,
  ) {
    return this.syncPassUc.execute({ businessId, passId });
  }
}
