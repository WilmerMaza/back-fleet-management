/**
 * Pruebas de las imágenes de marca del pase (medidas oficiales por proveedor).
 */
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { WalletCardDesign } from '../../application/ports/wallet-pass-issuer.port.js';
import { GOOGLE_PROGRAM_LOGO_SIZE, PassBrandImages } from './pass-brand-images.js';
import type { StampBackgroundLoader } from './stamp-background-loader.js';

const design: WalletCardDesign = {
  backgroundColor: '#1D4E89',
  foregroundColor: '#FFFFFF',
  labelColor: '#FFFFFF',
  stampColor: '#F4A340',
  stampPendingColor: null,
  stampIcon: 'star',
  brandLogoUrl: 'https://cdn/logo.png',
  brandSymbolUrl: 'https://cdn/symbol.png',
  stripUrl: null,
  headerText: null,
  secondaryText: null,
  organizationName: 'Lubricantes del Norte',
  revision: 2,
};

async function png(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 4, background: '#FF0000' } }).png().toBuffer();
}

function loader(files: Record<string, Buffer>): StampBackgroundLoader {
  return {
    load: async (url: string | null | undefined) => (url ? (files[url] ?? null) : null),
  } as unknown as StampBackgroundLoader;
}

async function size(buffer: Buffer) {
  const meta = await sharp(buffer).metadata();
  return { width: meta.width, height: meta.height, format: meta.format };
}

describe('PassBrandImages', () => {
  it('genera el programLogo de Google en 660×660 PNG', async () => {
    const images = new PassBrandImages(loader({ 'https://cdn/symbol.png': await png(256, 256) }));
    const logo = await images.googleProgramLogo(design);
    expect(await size(logo)).toEqual({
      width: GOOGLE_PROGRAM_LOGO_SIZE,
      height: GOOGLE_PROGRAM_LOGO_SIZE,
      format: 'png',
    });
  });

  it('sin isotipo usa el sello del programa, no un logo ajeno', async () => {
    const images = new PassBrandImages(loader({}));
    const logo = await images.googleProgramLogo({ ...design, brandSymbolUrl: null });
    const { data } = await sharp(logo).raw().toBuffer({ resolveWithObject: true });
    // Esquina = fondo del programa; centro = color del sello.
    expect([data[0], data[1], data[2]]).toEqual([0x1d, 0x4e, 0x89]);
    const mid = (330 * 660 + 330) * 4;
    expect([data[mid], data[mid + 1], data[mid + 2]]).toEqual([0xf4, 0xa3, 0x40]);
  });

  it('arma icon, logo y strip de Apple en @1x/@2x/@3x', async () => {
    const images = new PassBrandImages(
      loader({
        'https://cdn/logo.png': await png(640, 160),
        'https://cdn/symbol.png': await png(256, 256),
      }),
    );
    const files = await images.appleImages(design, { visitsInCycle: 3, visitsRequired: 12 });
    expect(await size(files['icon.png'])).toMatchObject({ width: 38, height: 38 });
    expect(await size(files['icon@3x.png'])).toMatchObject({ width: 114, height: 114 });
    // 640×160 (4:1) cabe en 160×50 pt limitado por el ancho.
    expect(await size(files['logo@2x.png'])).toMatchObject({ width: 320, height: 80 });
    expect(await size(files['strip.png'])).toEqual({ width: 375, height: 144, format: 'png' });
    expect(await size(files['strip@2x.png'])).toMatchObject({ width: 750, height: 288 });
    expect(await size(files['strip@3x.png'])).toMatchObject({ width: 1125, height: 432 });
  });

  it('omite el logo de Apple si el negocio no tiene marca', async () => {
    const images = new PassBrandImages(loader({}));
    const files = await images.appleImages(
      { ...design, brandLogoUrl: null, brandSymbolUrl: null },
      { visitsInCycle: 0, visitsRequired: 5 },
    );
    expect(Object.keys(files).some((name) => name.startsWith('logo'))).toBe(false);
    expect(files['icon@2x.png']).toBeDefined();
  });
});
