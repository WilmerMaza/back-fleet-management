/**
 * Imágenes del diseño de tarjeta: vista previa del editor y logo público.
 *
 * La vista previa usa el mismo renderizador que Wallet (`buildStampArtSvg`)
 * sobre el borrador sin guardar, y devuelve SVG (sin sharp) para que el
 * editor responda rápido; la foto de fondo la pone el navegador debajo.
 *
 * El logo del programa es el `programLogo` que Google exige en la clase:
 * 660×660 desde la versión publicada y la marca del negocio.
 */
import { Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { normalizeStampIcon } from '../domain/pass-design.js';
import { parseHex } from '../infrastructure/wallet/loyalty-stamp-hero.js';
import { PassBrandImages } from '../infrastructure/wallet/pass-brand-images.js';
import { buildStampArtSvg } from '../infrastructure/wallet/stamp-art.js';
import { resolveWalletCardDesign } from './load-wallet-card-snapshot.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class PreviewLoyaltyPassDesignUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(input: {
    businessId: string;
    programId: string;
    backgroundColor: string;
    stampColor?: string | null;
    stampPendingColor?: string | null;
    stampIcon?: string;
    visitsInCycle: number;
    visitsRequired?: number;
    canvas: 'googleHero' | 'appleStrip';
    withBackground?: boolean;
  }): Promise<string> {
    const program = await this.prisma.loyaltyProgram.findFirst({
      where: { businessId: input.businessId, id: input.programId },
      select: { visitsRequired: true },
    });
    if (!program) {
      throw Errors.loyaltyProgramNotFound();
    }
    const backgroundColor = parseHex(input.backgroundColor);
    if (!backgroundColor) {
      throw Errors.loyaltyInvalid('backgroundColor debe ser un color hex válido.');
    }
    return buildStampArtSvg({
      design: {
        backgroundColor,
        stampColor: parseHex(input.stampColor),
        stampPendingColor: parseHex(input.stampPendingColor),
        stampIcon: normalizeStampIcon(input.stampIcon),
      },
      visitsInCycle: input.visitsInCycle,
      visitsRequired: input.visitsRequired ?? program.visitsRequired,
      canvas: input.canvas,
      withBackground: Boolean(input.withBackground),
    });
  }
}

@Injectable()
export class RenderLoyaltyProgramLogoUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly brandImages: PassBrandImages,
  ) {}

  async execute(programId: string): Promise<Buffer> {
    if (!UUID.test(programId)) {
      throw Errors.loyaltyProgramNotFound();
    }
    const program = await this.prisma.loyaltyProgram.findFirst({
      where: { id: programId },
      include: {
        passDesign: true,
        business: { select: { name: true, branding: true } },
      },
    });
    if (!program) {
      throw Errors.loyaltyProgramNotFound();
    }
    const branding = program.business.branding;
    const design = resolveWalletCardDesign({
      design: program.passDesign,
      branding,
      businessName: branding?.displayName || program.business.name,
    });
    return this.brandImages.googleProgramLogo(design);
  }
}
