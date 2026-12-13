/**
 * QR in-house para que el cliente registre/abra su ficha digital de tarjeta.
 *
 * Codifica un link firmado (no usa Apple/Google Wallet todavía).
 */
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import {
  buildCardRegistrationUrl,
  signCardRegistrationLink,
} from '../infrastructure/qr/card-registration-link.js';
import {
  generateQrImage,
  type QrImageFormat,
} from '../infrastructure/qr/generate-qr.js';

@Injectable()
export class GetCardRegistrationQrUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(input: {
    businessId: string;
    cardId: string;
    format: QrImageFormat;
  }) {
    const card = await this.prisma.loyaltyCard.findFirst({
      where: { businessId: input.businessId, id: input.cardId },
      select: { id: true, status: true },
    });
    if (!card) {
      throw Errors.loyaltyCardNotFound();
    }
    if (card.status !== 'ACTIVE') {
      throw Errors.loyaltyInvalid('La tarjeta no está activa.');
    }

    const link = signCardRegistrationLink(input.businessId, input.cardId);
    const installUrl = buildCardRegistrationUrl(link);
    const image = await generateQrImage(installUrl, input.format);
    return { image, installUrl, exp: link.exp };
  }
}
