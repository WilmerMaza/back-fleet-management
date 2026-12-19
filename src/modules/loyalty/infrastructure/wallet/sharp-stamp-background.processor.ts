/**
 * Normaliza la foto de fondo del hero con sharp: detecta el formato por
 * contenido, corrige la orientación EXIF y recorta a 1032×812 (cover).
 *
 * JPEG porque es una foto: pesa una fracción del PNG y Wallet la descarga
 * en cada actualización del pase.
 */
import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { Errors } from '../../../../shared/common/app-error.js';
import type { StampBackgroundImagePort } from '../../application/ports/stamp-background-image.port.js';
import {
  STAMP_BACKGROUND_INPUT_FORMATS,
  STAMP_BACKGROUND_MIN_SIDE,
} from '../../domain/stamp-background.js';
import { STAMP_HERO_HEIGHT, STAMP_HERO_WIDTH } from './loyalty-stamp-hero.js';
// La foto se guarda a la medida del hero de Google; el strip de Apple la
// recorta en "cover" al componer (pierde franjas arriba y abajo).

@Injectable()
export class SharpStampBackgroundProcessor implements StampBackgroundImagePort {
  async normalize(input: Buffer): Promise<Buffer> {
    let meta: sharp.Metadata;
    try {
      meta = await sharp(input).metadata();
    } catch {
      throw Errors.loyaltyInvalid('El archivo no es una imagen válida.');
    }
    if (
      !meta.format ||
      !(STAMP_BACKGROUND_INPUT_FORMATS as readonly string[]).includes(meta.format)
    ) {
      throw Errors.loyaltyInvalid('Formato no admitido. Usa PNG, JPG o WebP.');
    }
    if (Math.min(meta.width ?? 0, meta.height ?? 0) < STAMP_BACKGROUND_MIN_SIDE) {
      throw Errors.loyaltyInvalid(
        `La imagen debe medir al menos ${STAMP_BACKGROUND_MIN_SIDE} px por lado.`,
      );
    }
    return sharp(input)
      .rotate()
      .resize({
        width: STAMP_HERO_WIDTH,
        height: STAMP_HERO_HEIGHT,
        fit: 'cover',
        position: 'attention',
      })
      .flatten({ background: '#FFFFFF' })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  }
}
