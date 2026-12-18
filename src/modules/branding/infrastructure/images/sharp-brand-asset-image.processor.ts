/**
 * Normaliza logos e isotipos con sharp: detecta el formato por contenido,
 * rasteriza SVG autocontenidos y entrega PNG dentro de la caja del tipo.
 *
 * El isotipo se centra en un lienzo cuadrado transparente (favicon y menú);
 * el logo conserva su proporción sin agrandarse.
 */
import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { Errors } from '../../../../shared/common/app-error.js';
import type { BrandAssetImageProcessorPort } from '../../application/ports/brand-asset-image.processor.port.js';
import {
  BRAND_ASSET_INPUT_FORMATS,
  BRAND_ASSET_MIN_SIDE,
  BRAND_ASSET_OUTPUT,
  svgHasExternalReferences,
  type BrandAssetKind,
} from '../../domain/brand-asset.js';

const SVG_DENSITY = 300;
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };

@Injectable()
export class SharpBrandAssetImageProcessor implements BrandAssetImageProcessorPort {
  async normalize(kind: BrandAssetKind, input: Buffer): Promise<Buffer> {
    const format = await this.detectFormat(input);
    if (format === 'svg' && svgHasExternalReferences(input.toString('utf8'))) {
      throw Errors.brandingAssetInvalid(
        'El SVG no puede tener scripts ni referencias a archivos externos.',
      );
    }

    const image = sharp(input, format === 'svg' ? { density: SVG_DENSITY } : {});
    const { width = 0, height = 0 } = await image.metadata();
    if (Math.min(width, height) < BRAND_ASSET_MIN_SIDE) {
      throw Errors.brandingAssetInvalid(
        `La imagen debe medir al menos ${BRAND_ASSET_MIN_SIDE} px por lado.`,
      );
    }

    const box = BRAND_ASSET_OUTPUT[kind];
    return image
      .rotate()
      .resize({
        width: box.width,
        height: box.height,
        fit: kind === 'symbol' ? 'contain' : 'inside',
        withoutEnlargement: kind === 'logo',
        background: TRANSPARENT,
      })
      .png({ compressionLevel: 9 })
      .toBuffer();
  }

  private async detectFormat(input: Buffer): Promise<string> {
    let format: string | undefined;
    try {
      format = (await sharp(input).metadata()).format;
    } catch {
      throw Errors.brandingAssetInvalid('El archivo no es una imagen válida.');
    }
    if (!format || !(BRAND_ASSET_INPUT_FORMATS as readonly string[]).includes(format)) {
      throw Errors.brandingAssetInvalid('Formato no admitido. Usa PNG, JPG, WebP o SVG.', {
        format: format ?? null,
      });
    }
    return format;
  }
}
