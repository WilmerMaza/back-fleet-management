/**
 * Imágenes de marca de los pases Wallet, generadas desde la marca del negocio.
 *
 * - Google `programLogo`: 660×660 PNG, cuadrado, con 15 % de margen porque
 *   Google aplica su propia máscara circular (no se entrega pre-recortado).
 * - Apple storeCard: `icon` 38 pt (iOS 27; antes 29 pt), `logo` hasta
 *   160×50 pt y `strip` 375×144 pt, cada uno en @1x/@2x/@3x.
 *
 * Fuente única: isotipo y logo de la marca blanca del negocio. Sin marca, el
 * icono es el sello del programa sobre su color de fondo y el pase Apple va
 * sin logo (solo `logoText`); nunca se usa la marca KONTI en otro tenant.
 */
import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import type { WalletCardDesign } from '../../application/ports/wallet-pass-issuer.port.js';
import { renderStampHeroImage } from './loyalty-stamp-hero-png.js';
import { parseHex, resolveStampTheme, stampIconPath } from './loyalty-stamp-hero.js';
import { buildStampArtSvg } from './stamp-art.js';
import { StampBackgroundLoader } from './stamp-background-loader.js';

export const GOOGLE_PROGRAM_LOGO_SIZE = 660;
const GOOGLE_LOGO_MARGIN = 0.15;
const APPLE_ICON_PT = 38;
const APPLE_LOGO_MAX_PT = { width: 160, height: 50 };
const SCALES = [1, 2, 3] as const;

export type AppleImageSet = Record<string, Buffer>;

function fileName(base: string, scale: number): string {
  return scale === 1 ? `${base}.png` : `${base}@${scale}x.png`;
}

@Injectable()
export class PassBrandImages {
  constructor(private readonly images: StampBackgroundLoader) {}

  /** Cuadrado de color de fondo con el isotipo (o el sello) centrado. */
  async squareMark(design: WalletCardDesign, size: number, margin: number): Promise<Buffer> {
    const background = parseHex(design.backgroundColor) ?? '#0F5B5B';
    const inner = Math.max(1, Math.round(size * (1 - margin * 2)));
    const symbol = await this.images.load(design.brandSymbolUrl);
    const mark = symbol
      ? await sharp(symbol)
          .resize({ width: inner, height: inner, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .png()
          .toBuffer()
      : await this.stampMark(design, inner);
    return sharp({
      create: { width: size, height: size, channels: 4, background },
    })
      .composite([{ input: mark, gravity: 'center' }])
      .png({ compressionLevel: 9 })
      .toBuffer();
  }

  googleProgramLogo(design: WalletCardDesign): Promise<Buffer> {
    return this.squareMark(design, GOOGLE_PROGRAM_LOGO_SIZE, GOOGLE_LOGO_MARGIN);
  }

  /**
   * `icon`, `logo` y `strip` del pase Apple. `logo` se omite si el negocio
   * no tiene logo ni isotipo (PassKit solo exige `icon`).
   */
  async appleImages(
    design: WalletCardDesign,
    progress: { visitsInCycle: number; visitsRequired: number },
  ): Promise<AppleImageSet> {
    const files: AppleImageSet = {};
    for (const scale of SCALES) {
      const px = APPLE_ICON_PT * scale;
      files[fileName('icon', scale)] = await this.squareMark(design, px, 0.12);
    }
    const logo = await this.appleLogoSource(design);
    if (logo) {
      for (const scale of SCALES) {
        files[fileName('logo', scale)] = await sharp(logo.buffer)
          .resize({
            width: (logo.square ? APPLE_LOGO_MAX_PT.height : APPLE_LOGO_MAX_PT.width) * scale,
            height: APPLE_LOGO_MAX_PT.height * scale,
            fit: 'inside',
          })
          .png({ compressionLevel: 9 })
          .toBuffer();
      }
    }
    const background = await this.images.load(design.stripUrl);
    const svg = buildStampArtSvg({
      design,
      visitsInCycle: progress.visitsInCycle,
      visitsRequired: progress.visitsRequired,
      canvas: 'appleStrip',
      withBackground: Boolean(background),
    });
    for (const scale of SCALES) {
      const image = await renderStampHeroImage(svg, background, scale / 3);
      // PassKit exige PNG en todos los recursos.
      files[fileName('strip', scale)] =
        image.contentType === 'image/png'
          ? image.body
          : await sharp(image.body).png({ compressionLevel: 9 }).toBuffer();
    }
    return files;
  }

  private async appleLogoSource(
    design: WalletCardDesign,
  ): Promise<{ buffer: Buffer; square: boolean } | null> {
    const wide = await this.images.load(design.brandLogoUrl);
    if (wide) {
      return { buffer: wide, square: false };
    }
    const symbol = await this.images.load(design.brandSymbolUrl);
    return symbol ? { buffer: symbol, square: true } : null;
  }

  private async stampMark(design: WalletCardDesign, size: number): Promise<Buffer> {
    const theme = resolveStampTheme({
      backgroundColor: design.backgroundColor,
      filledColor: design.stampColor,
      pendingColor: design.stampPendingColor,
    });
    const r = size / 2;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${-r} ${-r} ${size} ${size}">` +
      `<path d="${stampIconPath(design.stampIcon, r * 0.92)}" fill="${theme.filledColor}" fill-rule="evenodd"/>` +
      `</svg>`;
    return sharp(Buffer.from(svg)).png().toBuffer();
  }
}
