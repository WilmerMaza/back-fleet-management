/**
 * Pruebas del procesador sharp: formatos, tamaño mínimo y caja de salida.
 */
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { AppError } from '../../../../shared/common/app-error.js';
import { SharpBrandAssetImageProcessor } from './sharp-brand-asset-image.processor.js';

const processor = new SharpBrandAssetImageProcessor();

function png(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 4, background: { r: 15, g: 91, b: 91, alpha: 1 } },
  })
    .png()
    .toBuffer();
}

describe('SharpBrandAssetImageProcessor', () => {
  it('isotipo → PNG cuadrado 256×256', async () => {
    const out = await processor.normalize('symbol', await png(400, 200));
    const meta = await sharp(out).metadata();
    expect(meta).toMatchObject({ format: 'png', width: 256, height: 256 });
  });

  it('logo conserva proporción dentro de 640×160 sin agrandar', async () => {
    const big = await sharp(await processor.normalize('logo', await png(1280, 160))).metadata();
    expect(big).toMatchObject({ width: 640, height: 80 });
    const small = await sharp(await processor.normalize('logo', await png(200, 50))).metadata();
    expect(small).toMatchObject({ width: 200, height: 50 });
  });

  it('rasteriza SVG autocontenido', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#0F5B5B"/></svg>',
    );
    const meta = await sharp(await processor.normalize('symbol', svg)).metadata();
    expect(meta.format).toBe('png');
  });

  it('rechaza SVG con script', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><script>alert(1)</script></svg>',
    );
    await expect(processor.normalize('symbol', svg)).rejects.toMatchObject({
      code: 'BRANDING_ASSET_INVALID',
    });
  });

  it('rechaza archivos que no son imagen y las muy pequeñas', async () => {
    await expect(processor.normalize('logo', Buffer.from('hola'))).rejects.toBeInstanceOf(AppError);
    await expect(processor.normalize('logo', await png(16, 16))).rejects.toMatchObject({
      code: 'BRANDING_ASSET_INVALID',
    });
  });
});
