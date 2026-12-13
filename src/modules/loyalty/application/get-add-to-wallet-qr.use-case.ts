/**
 * Devuelve imagen QR in-house del installUrl de un pase Wallet.
 * No se usa para registrar visitas ni identificar clientes.
 */
import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import {
  generateQrImage,
  type QrImageFormat,
} from '../infrastructure/qr/generate-qr.js';

@Injectable()
export class GetAddToWalletQrUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(input: {
    businessId: string;
    passId: string;
    format: QrImageFormat;
  }) {
    const pass = await this.prisma.walletPass.findFirst({
      where: { businessId: input.businessId, id: input.passId },
    });
    if (!pass) {
      throw Errors.loyaltyWalletPassNotFound();
    }
    if (!pass.installUrl) {
      throw Errors.loyaltyInvalid(
        'El pase aún no tiene URL de instalación para generar el QR.',
      );
    }
    if (pass.revokedAt) {
      throw Errors.loyaltyInvalid('El pase está revocado.');
    }
    return generateQrImage(pass.installUrl, input.format);
  }
}

/** Hash de token de autenticación PassKit (nunca guardar plaintext). */
export function hashPassAuthToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
