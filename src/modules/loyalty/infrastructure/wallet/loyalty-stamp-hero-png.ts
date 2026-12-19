/**
 * Rasteriza el lienzo de sellos para Wallet.
 *
 * Sin foto: PNG del SVG (colores planos, nítido y liviano). Con foto: la foto
 * se recorta a la medida del lienzo, el SVG (velo + sellos) se compone encima
 * y sale en JPEG, que pesa una fracción del PNG para una imagen fotográfica.
 * `scale` reduce el resultado (strip Apple @2x/@1x a partir del @3x).
 */
import sharp from 'sharp';

export interface StampHeroImage {
  body: Buffer;
  contentType: 'image/png' | 'image/jpeg';
}

function svgSize(svg: string): { width: number; height: number } {
  const width = Number(/width="(\d+)"/.exec(svg)?.[1] ?? 0);
  const height = Number(/height="(\d+)"/.exec(svg)?.[1] ?? 0);
  return { width, height };
}

export async function renderStampHeroPng(svg: string, scale = 1): Promise<Buffer> {
  const { width, height } = svgSize(svg);
  const image = sharp(Buffer.from(svg));
  if (scale !== 1 && width && height) {
    image.resize({ width: Math.round(width * scale), height: Math.round(height * scale) });
  }
  return image.png({ compressionLevel: 9 }).toBuffer();
}

export async function renderStampHeroImage(
  svg: string,
  background?: Buffer | null,
  scale = 1,
): Promise<StampHeroImage> {
  if (!background) {
    return { body: await renderStampHeroPng(svg, scale), contentType: 'image/png' };
  }
  const { width, height } = svgSize(svg);
  const composed = await sharp(background)
    .resize({ width, height, fit: 'cover' })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .toBuffer();
  const output = sharp(composed);
  if (scale !== 1) {
    output.resize({ width: Math.round(width * scale), height: Math.round(height * scale) });
  }
  const body = await output.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  return { body, contentType: 'image/jpeg' };
}
