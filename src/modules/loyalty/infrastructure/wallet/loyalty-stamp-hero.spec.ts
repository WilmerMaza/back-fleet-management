/**
 * Pruebas del lienzo de sellos (SVG + raster) para Google y Apple.
 */
import { describe, expect, it } from 'vitest';
import { STAMP_ICONS } from '../../domain/pass-design.js';
import { renderStampHeroImage, renderStampHeroPng } from './loyalty-stamp-hero-png.js';
import {
  STAMP_CANVAS,
  STAMP_GRID_MAX,
  STAMP_HERO_HEIGHT,
  STAMP_HERO_WIDTH,
  buildStampHeroSvg,
  contrast,
  planStampHero,
  resolveStampTheme,
  type StampCanvas,
} from './loyalty-stamp-hero.js';

function svgFor(
  filled: number,
  required: number,
  theme = resolveStampTheme(null),
  canvas: StampCanvas = STAMP_CANVAS.googleHero,
) {
  return buildStampHeroSvg(planStampHero(filled, required, canvas), theme);
}

function countState(svg: string, state: 'filled' | 'empty'): number {
  return svg.split(`data-state="${state}"`).length - 1;
}

describe('planStampHero', () => {
  it.each([1, 3, 5, 8, 12, 20, STAMP_GRID_MAX])('dibuja exactamente %i sellos', (required) => {
    for (const canvas of Object.values(STAMP_CANVAS)) {
      const svg = svgFor(0, required, undefined, canvas);
      expect(countState(svg, 'empty')).toBe(required);
      expect(countState(svg, 'filled')).toBe(0);
    }
  });

  it('reparte 12 sellos en filas parejas dentro del lienzo', () => {
    for (const canvas of Object.values(STAMP_CANVAS)) {
      const plan = planStampHero(0, 12, canvas);
      expect(plan.kind).toBe('grid');
      if (plan.kind !== 'grid') continue;
      const rows = new Map<number, number>();
      for (const c of plan.centers) {
        rows.set(c.y, (rows.get(c.y) ?? 0) + 1);
        expect(c.x - plan.radius).toBeGreaterThanOrEqual(0);
        expect(c.x + plan.radius).toBeLessThanOrEqual(canvas.width);
        expect(c.y - plan.radius).toBeGreaterThanOrEqual(0);
        expect(c.y + plan.radius).toBeLessThanOrEqual(canvas.height);
      }
      expect(rows.size).toBeGreaterThan(1);
      const sizes = [...rows.values()];
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it('usa una sola fila cuando caben', () => {
    const plan = planStampHero(0, 5, STAMP_CANVAS.appleStrip);
    expect(plan.kind).toBe('grid');
    if (plan.kind === 'grid') {
      expect(new Set(plan.centers.map((c) => c.y)).size).toBe(1);
    }
  });

  it('cambia a barra sin texto por encima del máximo', () => {
    const svg = svgFor(4, STAMP_GRID_MAX + 1);
    expect(svg).toContain('data-state="track"');
    expect(svg).toContain('data-state="bar"');
    expect(svg).not.toContain('<text');
  });

  it('marca solo los sellos completados y no se pasa del total', () => {
    expect(countState(svgFor(4, 8), 'filled')).toBe(4);
    expect(countState(svgFor(4, 8), 'empty')).toBe(4);
    expect(countState(svgFor(20, 5), 'filled')).toBe(5);
    expect(countState(svgFor(20, 5), 'empty')).toBe(0);
  });

  it('achica el sello cuando hay más visitas', () => {
    const few = planStampHero(0, 5);
    const many = planStampHero(0, 12);
    if (few.kind === 'grid' && many.kind === 'grid') {
      expect(many.radius).toBeLessThan(few.radius);
    }
  });
});

describe('resolveStampTheme', () => {
  it('respeta los colores del tenant', () => {
    const theme = resolveStampTheme({
      backgroundColor: '#1D4E89',
      filledColor: '#F4A340',
      pendingColor: '#3A6AA5',
    });
    expect(theme).toMatchObject({
      backgroundColor: '#1D4E89',
      filledColor: '#F4A340',
      pendingColor: '#3A6AA5',
    });
    const svg = buildStampHeroSvg(planStampHero(2, 5), theme);
    expect(svg).toContain('#F4A340');
    expect(svg).toContain('#3A6AA5');
  });

  it('ignora colores inválidos y cae a los de plataforma', () => {
    const theme = resolveStampTheme({ backgroundColor: 'verde', filledColor: '#GGGGGG' });
    expect(theme.backgroundColor).toBe('#0F5B5B');
    expect(theme.filledColor).toBe('#19C3B1');
  });

  it('corrige sellos invisibles sobre el fondo', () => {
    const theme = resolveStampTheme({
      backgroundColor: '#112233',
      filledColor: '#112233',
      pendingColor: '#112233',
    });
    expect(contrast(theme.filledColor, theme.backgroundColor)).toBeGreaterThanOrEqual(2);
    expect(theme.pendingColor).not.toBe('#112233');
    expect(contrast(theme.markColor, theme.filledColor)).toBeGreaterThanOrEqual(2.5);
  });

  it('distingue el pendiente del completado', () => {
    const theme = resolveStampTheme({
      backgroundColor: '#0F5B5B',
      filledColor: '#19C3B1',
      pendingColor: '#19C3B1',
    });
    expect(theme.pendingColor).not.toBe('#19C3B1');
  });
});

describe('buildStampHeroSvg', () => {
  it.each(STAMP_ICONS)('dibuja el icono %s sin texto', (icon) => {
    const svg = buildStampHeroSvg(planStampHero(2, 5), resolveStampTheme(null), icon);
    expect(countState(svg, 'filled')).toBe(2);
    expect(countState(svg, 'empty')).toBe(3);
    expect(svg).not.toContain('<text');
    expect(svg).not.toContain('NaN');
  });

  it('solo el círculo lleva marca dentro del sello', () => {
    const theme = resolveStampTheme(null);
    expect(buildStampHeroSvg(planStampHero(2, 5), theme, 'circle')).toContain('stroke-linecap');
    expect(buildStampHeroSvg(planStampHero(2, 5), theme, 'star')).not.toContain('stroke-linecap');
  });

  it('declara el lienzo de cada proveedor', () => {
    const hero = svgFor(1, 5);
    expect(hero).toContain(`width="${STAMP_HERO_WIDTH}"`);
    expect(hero).toContain(`height="${STAMP_HERO_HEIGHT}"`);
    const strip = svgFor(1, 5, undefined, STAMP_CANVAS.appleStrip);
    expect(strip).toContain('width="1125"');
    expect(strip).toContain('height="432"');
  });

  it('con foto de fondo cambia el fondo sólido por un velo translúcido', () => {
    const svg = buildStampHeroSvg(planStampHero(2, 5), resolveStampTheme(null), 'circle', {
      scrimOpacity: 0.45,
    });
    expect(svg).toContain('data-layer="scrim"');
    expect(svg).toContain('fill-opacity="0.45"');
    expect(svgFor(2, 5)).not.toContain('data-layer="scrim"');
  });

  it('compone los sellos sobre la foto y sale en JPEG del tamaño del hero', async () => {
    const sharp = (await import('sharp')).default;
    const photo = await sharp({
      create: { width: 1600, height: 900, channels: 3, background: '#8A5A2B' },
    })
      .jpeg()
      .toBuffer();
    const svg = buildStampHeroSvg(planStampHero(3, 8), resolveStampTheme(null), 'circle', {
      scrimOpacity: 0.45,
    });
    const image = await renderStampHeroImage(svg, photo);
    expect(image.contentType).toBe('image/jpeg');
    const meta = await sharp(image.body).metadata();
    expect(meta.width).toBe(STAMP_HERO_WIDTH);
    expect(meta.height).toBe(STAMP_HERO_HEIGHT);
  });

  it('escala el strip de Apple a @2x y @1x', async () => {
    const sharp = (await import('sharp')).default;
    const svg = svgFor(3, 8, undefined, STAMP_CANVAS.appleStrip);
    const x2 = await renderStampHeroPng(svg, 2 / 3);
    const x1 = await renderStampHeroPng(svg, 1 / 3);
    expect(await sharp(x2).metadata()).toMatchObject({ width: 750, height: 288 });
    expect(await sharp(x1).metadata()).toMatchObject({ width: 375, height: 144 });
  });

  it('genera un PNG del tamaño esperado y peso razonable', async () => {
    const png = await renderStampHeroPng(svgFor(3, 8));
    expect(png.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect(png.byteLength).toBeLessThan(400_000);
    const sharp = (await import('sharp')).default;
    const meta = await sharp(png).metadata();
    expect(meta.width).toBe(STAMP_HERO_WIDTH);
    expect(meta.height).toBe(STAMP_HERO_HEIGHT);
  });
});
