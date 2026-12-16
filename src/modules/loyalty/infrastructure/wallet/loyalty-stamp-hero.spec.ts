/**
 * Pruebas del hero de sellos (SVG + PNG) para Google Wallet.
 */
import { describe, expect, it } from 'vitest';
import { renderStampHeroPng } from './loyalty-stamp-hero-png.js';
import {
  STAMP_HERO_HEIGHT,
  STAMP_HERO_WIDTH,
  buildStampHeroSvg,
  planStampHero,
  resolveStampTheme,
} from './loyalty-stamp-hero.js';

function svgFor(filled: number, required: number, theme = resolveStampTheme(null)) {
  return buildStampHeroSvg(planStampHero(filled, required), theme);
}

function countState(svg: string, state: 'filled' | 'empty'): number {
  return svg.split(`data-state="${state}"`).length - 1;
}

describe('planStampHero', () => {
  it.each([1, 3, 5, 6, 8, 10])('dibuja %i círculos exactos', (required) => {
    const plan = planStampHero(0, required);
    expect(plan.kind).toBe('circles');
    if (plan.kind === 'circles') {
      expect(plan.required).toBe(required);
    }
    const svg = svgFor(0, required);
    expect(countState(svg, 'empty')).toBe(required);
    expect(countState(svg, 'filled')).toBe(0);
  });

  it.each([15, 30])('usa barra compacta con %i visitas', (required) => {
    const plan = planStampHero(4, required);
    expect(plan.kind).toBe('compact');
    const svg = svgFor(4, required);
    expect(countState(svg, 'filled')).toBe(0);
    expect(countState(svg, 'empty')).toBe(0);
    expect(svg).toContain('data-state="track"');
    expect(svg).toContain(`4 / ${required}`);
  });

  it('marca solo los sellos completados en un progreso intermedio', () => {
    const svg = svgFor(4, 8);
    expect(countState(svg, 'filled')).toBe(4);
    expect(countState(svg, 'empty')).toBe(4);
  });

  it('no dibuja más sellos que los requeridos', () => {
    const svg = svgFor(20, 5);
    expect(countState(svg, 'filled')).toBe(5);
    expect(countState(svg, 'empty')).toBe(0);
  });

  it('celebra el ciclo completo', () => {
    const svg = svgFor(8, 8);
    expect(countState(svg, 'filled')).toBe(8);
    expect(countState(svg, 'empty')).toBe(0);
  });

  it('achica el radio cuando hay más círculos', () => {
    const few = planStampHero(0, 5);
    const many = planStampHero(0, 10);
    expect(few.kind).toBe('circles');
    expect(many.kind).toBe('circles');
    if (few.kind === 'circles' && many.kind === 'circles') {
      expect(many.radius).toBeLessThan(few.radius);
    }
  });
});

describe('resolveStampTheme', () => {
  it('usa colores distintos por tenant', () => {
    const a = resolveStampTheme({
      backgroundColor: '#0F5B5B',
      filledColor: '#19C3B1',
      checkColor: '#FFFFFF',
    });
    const b = resolveStampTheme({
      backgroundColor: '#1D4E89',
      filledColor: '#F4A340',
      checkColor: '#FFFFFF',
    });
    const svgA = svgFor(2, 5, a);
    const svgB = svgFor(2, 5, b);
    expect(svgA).toContain(a.filledColor);
    expect(svgB).toContain(b.filledColor);
    expect(svgA).not.toContain(b.backgroundColor);
    expect(svgB).not.toContain(a.backgroundColor);
  });

  it('ignora colores inválidos y cae al verde de marca', () => {
    const theme = resolveStampTheme({
      backgroundColor: 'verde',
      filledColor: '#GGGGGG',
      checkColor: '',
    });
    expect(theme.backgroundColor).toBe('#0F5B5B');
    expect(theme.filledColor).toBe('#19C3B1');
    // Blanco sobre turquesa no alcanza contraste; el check pasa a tinta.
    expect(theme.checkColor).toBe('#0F172A');
    expect(theme.captionColor).toBe('#FFFFFF');
  });

  it('corrige un sello del mismo color que el fondo', () => {
    const theme = resolveStampTheme({
      backgroundColor: '#112233',
      filledColor: '#112233',
      checkColor: '#112233',
    });
    expect(theme.filledColor).not.toBe('#112233');
    expect(theme.checkColor.toUpperCase()).not.toBe(theme.filledColor);
  });
});

describe('buildStampHeroSvg', () => {
  it('dibuja gotas de aceite cuando el icono es oil_drop', () => {
    const svg = buildStampHeroSvg(
      planStampHero(2, 5),
      resolveStampTheme({
        backgroundColor: '#0F1115',
        filledColor: '#F5CE68',
        checkColor: '#0F1115',
      }),
      'oil_drop',
    );
    expect(countState(svg, 'filled')).toBe(2);
    expect(countState(svg, 'empty')).toBe(3);
    expect(svg).toContain('#F5CE68');
    expect(svg).not.toContain('<circle');
  });

  it('declara el lienzo oficial del hero', () => {
    const svg = svgFor(1, 5);
    expect(svg).toContain(`width="${STAMP_HERO_WIDTH}"`);
    expect(svg).toContain(`height="${STAMP_HERO_HEIGHT}"`);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).not.toContain('<text');
  });

  it('genera un PNG del tamaño esperado y peso razonable', async () => {
    const png = await renderStampHeroPng(svgFor(3, 8));
    expect(png.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect(png.byteLength).toBeGreaterThan(1000);
    expect(png.byteLength).toBeLessThan(400_000);
    const sharp = (await import('sharp')).default;
    const meta = await sharp(png).metadata();
    expect(meta.width).toBe(STAMP_HERO_WIDTH);
    expect(meta.height).toBe(STAMP_HERO_HEIGHT);
  });
});
