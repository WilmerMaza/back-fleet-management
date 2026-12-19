/**
 * SVG determinista de sellos para Wallet: hero de Google y strip de Apple.
 *
 * Wallet no dibuja sellos: esta imagen es la franja visual del pase. Se pinta
 * un sello vectorial por visita requerida (5 → 5, 12 → 12), repartidos en
 * filas equilibradas según la proporción del lienzo. Sin texto: en el runtime
 * de Vercel no hay fuentes y el contador ya lo muestra cada proveedor.
 *
 * Lienzos: hero Google 1032×812 (recomendación vigente, PNG/JPEG) y strip
 * Apple storeCard 1125×432 (@3x de 375×144 pt).
 */
import type { StampIconName } from '../../domain/pass-design.js';

export const STAMP_HERO_WIDTH = 1032;
export const STAMP_HERO_HEIGHT = 812;

export interface StampCanvas {
  width: number;
  height: number;
  /** Margen interior relativo al lado menor. */
  padding: number;
  /** Radio máximo para que pocos sellos no se vean desproporcionados. */
  maxRadius: number;
}

export const STAMP_CANVAS = {
  googleHero: { width: STAMP_HERO_WIDTH, height: STAMP_HERO_HEIGHT, padding: 0.12, maxRadius: 92 },
  appleStrip: { width: 1125, height: 432, padding: 0.12, maxRadius: 84 },
} as const satisfies Record<string, StampCanvas>;

export type StampCanvasName = keyof typeof STAMP_CANVAS;

/** Por encima de este número los sellos serían ilegibles: se usa una barra. */
export const STAMP_GRID_MAX = 30;

const DEFAULT_BACKGROUND = '#0F5B5B';
const DEFAULT_FILLED = '#19C3B1';
const INK = '#0F172A';
const WHITE = '#FFFFFF';
const GAP_RATIO = 0.42;

export interface StampTheme {
  backgroundColor: string;
  filledColor: string;
  pendingColor: string;
  /** Marca dentro del sello completado (solo icono círculo). */
  markColor: string;
}

export interface StampThemeInput {
  backgroundColor?: string | null;
  filledColor?: string | null;
  pendingColor?: string | null;
}

export type StampHeroPlan =
  | {
      kind: 'grid';
      required: number;
      filled: number;
      radius: number;
      centers: Array<{ x: number; y: number }>;
      canvas: StampCanvas;
    }
  | {
      kind: 'bar';
      required: number;
      filled: number;
      canvas: StampCanvas;
    };

function clampCount(visitsInCycle: number, visitsRequired: number) {
  const required = Math.max(1, Math.floor(visitsRequired) || 1);
  const filled = Math.min(Math.max(0, Math.floor(visitsInCycle) || 0), required);
  return { required, filled };
}

/** Reparte `count` en `rows` filas lo más parejas posible (las largas arriba). */
function rowSizes(count: number, rows: number): number[] {
  const base = Math.floor(count / rows);
  const extra = count % rows;
  return Array.from({ length: rows }, (_, i) => base + (i < extra ? 1 : 0));
}

/**
 * Elige el número de filas que deja el sello más grande dentro del lienzo y
 * centra cada fila.
 */
export function planStampHero(
  visitsInCycle: number,
  visitsRequired: number,
  canvas: StampCanvas = STAMP_CANVAS.googleHero,
): StampHeroPlan {
  const { required, filled } = clampCount(visitsInCycle, visitsRequired);
  if (required > STAMP_GRID_MAX) {
    return { kind: 'bar', required, filled, canvas };
  }
  const pad = Math.min(canvas.width, canvas.height) * canvas.padding;
  const innerW = canvas.width - pad * 2;
  const innerH = canvas.height - pad * 2;

  let best = { rows: 1, radius: 0 };
  for (let rows = 1; rows <= required; rows += 1) {
    const cols = Math.ceil(required / rows);
    const cellW = innerW / (cols + GAP_RATIO * (cols - 1));
    const cellH = innerH / (rows + GAP_RATIO * (rows - 1));
    const radius = Math.min(cellW, cellH, canvas.maxRadius * 2) / 2;
    // Otra fila solo si el sello crece de verdad: una fila se lee mejor.
    if (radius > best.radius * 1.15) {
      best = { rows, radius };
    }
  }
  const radius = Math.round(best.radius * 10) / 10;
  const step = radius * 2 * (1 + GAP_RATIO);
  const sizes = rowSizes(required, best.rows);
  const blockH = radius * 2 * best.rows + radius * 2 * GAP_RATIO * (best.rows - 1);
  const top = (canvas.height - blockH) / 2 + radius;
  const centers: Array<{ x: number; y: number }> = [];
  sizes.forEach((size, row) => {
    const rowW = radius * 2 * size + radius * 2 * GAP_RATIO * (size - 1);
    const left = (canvas.width - rowW) / 2 + radius;
    for (let i = 0; i < size; i += 1) {
      centers.push({
        x: Math.round((left + i * step) * 10) / 10,
        y: Math.round((top + row * step) * 10) / 10,
      });
    }
  });
  return { kind: 'grid', required, filled, radius, centers, canvas };
}

export function parseHex(value: string | null | undefined): string | null {
  const raw = value?.trim() ?? '';
  const short = /^#([0-9a-fA-F]{3})$/.exec(raw);
  if (short) {
    const [r, g, b] = short[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const full = /^#([0-9a-fA-F]{6})$/.exec(raw);
  return full ? `#${full[1].toUpperCase()}` : null;
}

function rgb(hex: string): [number, number, number] {
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function mix(a: string, b: string, weightB: number): string {
  const [ar, ag, ab] = rgb(a);
  const [br, bg, bb] = rgb(b);
  const w = Math.min(1, Math.max(0, weightB));
  const channel = (from: number, to: number) =>
    Math.round(from + (to - from) * w)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(ar, br)}${channel(ag, bg)}${channel(ab, bb)}`.toUpperCase();
}

function readableOn(color: string): string {
  return contrast(WHITE, color) >= contrast(INK, color) ? WHITE : INK;
}

/** Hueco del sello pendiente: un tono del fondo hacia blanco o tinta. */
export function derivePendingColor(backgroundColor: string): string {
  return mix(backgroundColor, readableOn(backgroundColor), 0.3);
}

/**
 * Colores del programa con fallback y contraste mínimo: el sello completado
 * debe leerse sobre el fondo y distinguirse del pendiente.
 */
export function resolveStampTheme(input: StampThemeInput | null | undefined): StampTheme {
  const backgroundColor = parseHex(input?.backgroundColor) ?? DEFAULT_BACKGROUND;
  let filledColor = parseHex(input?.filledColor) ?? DEFAULT_FILLED;
  if (contrast(filledColor, backgroundColor) < 2) {
    filledColor = contrast(DEFAULT_FILLED, backgroundColor) >= 2 ? DEFAULT_FILLED : readableOn(backgroundColor);
  }
  let pendingColor = parseHex(input?.pendingColor) ?? derivePendingColor(backgroundColor);
  if (contrast(pendingColor, backgroundColor) < 1.15 || contrast(pendingColor, filledColor) < 1.3) {
    pendingColor = derivePendingColor(backgroundColor);
  }
  return { backgroundColor, filledColor, pendingColor, markColor: readableOn(filledColor) };
}

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function starPath(r: number): string {
  const points: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? r : r * 0.45;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    points.push(`${n(Math.cos(angle) * radius)} ${n(Math.sin(angle) * radius + r * 0.06)}`);
  }
  return `M ${points.join(' L ')} Z`;
}

/** Trazos del icono centrados en (0,0) y contenidos en un radio `r`. */
export function stampIconPath(icon: StampIconName, r: number): string {
  switch (icon) {
    case 'drop':
      return (
        `M 0 ${n(-r * 0.95)} ` +
        `C ${n(r * 0.62)} ${n(-r * 0.42)} ${n(r * 0.82)} ${n(r * 0.02)} ${n(r * 0.82)} ${n(r * 0.28)} ` +
        `C ${n(r * 0.82)} ${n(r * 0.72)} ${n(r * 0.46)} ${n(r)} 0 ${n(r)} ` +
        `C ${n(-r * 0.46)} ${n(r)} ${n(-r * 0.82)} ${n(r * 0.72)} ${n(-r * 0.82)} ${n(r * 0.28)} ` +
        `C ${n(-r * 0.82)} ${n(r * 0.02)} ${n(-r * 0.62)} ${n(-r * 0.42)} 0 ${n(-r * 0.95)} Z`
      );
    case 'star':
      return starPath(r);
    case 'heart':
      return (
        `M 0 ${n(r * 0.85)} ` +
        `C ${n(-r * 0.15)} ${n(r * 0.72)} ${n(-r)} ${n(r * 0.25)} ${n(-r)} ${n(-r * 0.25)} ` +
        `C ${n(-r)} ${n(-r * 0.65)} ${n(-r * 0.68)} ${n(-r * 0.9)} ${n(-r * 0.4)} ${n(-r * 0.9)} ` +
        `C ${n(-r * 0.15)} ${n(-r * 0.9)} 0 ${n(-r * 0.72)} 0 ${n(-r * 0.55)} ` +
        `C 0 ${n(-r * 0.72)} ${n(r * 0.15)} ${n(-r * 0.9)} ${n(r * 0.4)} ${n(-r * 0.9)} ` +
        `C ${n(r * 0.68)} ${n(-r * 0.9)} ${n(r)} ${n(-r * 0.65)} ${n(r)} ${n(-r * 0.25)} ` +
        `C ${n(r)} ${n(r * 0.25)} ${n(r * 0.15)} ${n(r * 0.72)} 0 ${n(r * 0.85)} Z`
      );
    case 'cup':
      return (
        `M ${n(-r * 0.82)} ${n(-r * 0.55)} H ${n(r * 0.32)} V ${n(r * 0.3)} ` +
        `Q ${n(r * 0.32)} ${n(r * 0.8)} ${n(-r * 0.13)} ${n(r * 0.8)} H ${n(-r * 0.37)} ` +
        `Q ${n(-r * 0.82)} ${n(r * 0.8)} ${n(-r * 0.82)} ${n(r * 0.3)} Z ` +
        `M ${n(r * 0.32)} ${n(-r * 0.35)} H ${n(r * 0.52)} ` +
        `A ${n(r * 0.3)} ${n(r * 0.3)} 0 0 1 ${n(r * 0.52)} ${n(r * 0.25)} H ${n(r * 0.32)} ` +
        `V ${n(r * 0.09)} H ${n(r * 0.5)} ` +
        `A ${n(r * 0.14)} ${n(r * 0.14)} 0 0 0 ${n(r * 0.5)} ${n(-r * 0.19)} H ${n(r * 0.32)} Z`
      );
    case 'gift':
      return (
        // Tapa y caja partidas por la cinta; lazo con dos óvalos.
        `M ${n(-r * 0.88)} ${n(-r * 0.3)} H ${n(-r * 0.1)} V ${n(r * 0.02)} H ${n(-r * 0.88)} Z ` +
        `M ${n(r * 0.1)} ${n(-r * 0.3)} H ${n(r * 0.88)} V ${n(r * 0.02)} H ${n(r * 0.1)} Z ` +
        `M ${n(-r * 0.74)} ${n(r * 0.1)} H ${n(-r * 0.1)} V ${n(r * 0.88)} H ${n(-r * 0.74)} Z ` +
        `M ${n(r * 0.1)} ${n(r * 0.1)} H ${n(r * 0.74)} V ${n(r * 0.88)} H ${n(r * 0.1)} Z ` +
        `M ${n(-r * 0.04)} ${n(-r * 0.36)} ` +
        `C ${n(-r * 0.3)} ${n(-r * 0.36)} ${n(-r * 0.62)} ${n(-r * 0.5)} ${n(-r * 0.5)} ${n(-r * 0.72)} ` +
        `C ${n(-r * 0.38)} ${n(-r * 0.92)} ${n(-r * 0.12)} ${n(-r * 0.7)} ${n(-r * 0.04)} ${n(-r * 0.36)} Z ` +
        `M ${n(r * 0.04)} ${n(-r * 0.36)} ` +
        `C ${n(r * 0.3)} ${n(-r * 0.36)} ${n(r * 0.62)} ${n(-r * 0.5)} ${n(r * 0.5)} ${n(-r * 0.72)} ` +
        `C ${n(r * 0.38)} ${n(-r * 0.92)} ${n(r * 0.12)} ${n(-r * 0.7)} ${n(r * 0.04)} ${n(-r * 0.36)} Z`
      );
    case 'circle':
    default:
      return (
        `M ${n(-r)} 0 A ${n(r)} ${n(r)} 0 1 0 ${n(r)} 0 ` +
        `A ${n(r)} ${n(r)} 0 1 0 ${n(-r)} 0 Z`
      );
  }
}

function checkMark(r: number, color: string): string {
  return (
    `<path d="M ${n(-r * 0.38)} ${n(r * 0.02)} L ${n(-r * 0.08)} ${n(r * 0.32)} L ${n(r * 0.42)} ${n(-r * 0.28)}" ` +
    `fill="none" stroke="${color}" stroke-width="${n(r * 0.16)}" stroke-linecap="round" stroke-linejoin="round"/>`
  );
}

function gridSvg(
  plan: Extract<StampHeroPlan, { kind: 'grid' }>,
  theme: StampTheme,
  icon: StampIconName,
): string {
  const path = stampIconPath(icon, plan.radius);
  return plan.centers
    .map((c, i) => {
      const filled = i < plan.filled;
      const color = filled ? theme.filledColor : theme.pendingColor;
      const mark = filled && icon === 'circle' ? checkMark(plan.radius, theme.markColor) : '';
      return (
        `<g data-state="${filled ? 'filled' : 'empty'}" transform="translate(${n(c.x)} ${n(c.y)})">` +
        `<path d="${path}" fill="${color}" fill-rule="evenodd"/>${mark}</g>`
      );
    })
    .join('');
}

function barSvg(plan: Extract<StampHeroPlan, { kind: 'bar' }>, theme: StampTheme): string {
  const { width: w, height: h } = plan.canvas;
  const height = Math.round(h * 0.12);
  const x = Math.round(w * 0.1);
  const y = Math.round((h - height) / 2);
  const width = w - x * 2;
  const fillWidth = Math.round((width * plan.filled) / plan.required);
  return (
    `<rect data-state="track" x="${x}" y="${y}" width="${width}" height="${height}" rx="${height / 2}" fill="${theme.pendingColor}"/>` +
    (fillWidth > 0
      ? `<rect data-state="bar" x="${x}" y="${y}" width="${fillWidth}" height="${height}" rx="${height / 2}" fill="${theme.filledColor}"/>`
      : '')
  );
}

export interface StampHeroOptions {
  /**
   * Opacidad del velo del color de fondo cuando hay foto debajo. Sin valor,
   * el fondo es sólido. El SVG nunca embebe la foto: la compone sharp.
   */
  scrimOpacity?: number;
}

/** SVG completo. Sin datos personales, códigos ni texto. */
export function buildStampHeroSvg(
  plan: StampHeroPlan,
  theme: StampTheme,
  icon: StampIconName = 'circle',
  options: StampHeroOptions = {},
): string {
  const { width, height } = plan.canvas;
  const graphic = plan.kind === 'grid' ? gridSvg(plan, theme, icon) : barSvg(plan, theme);
  const scrim = options.scrimOpacity;
  const base =
    scrim === undefined
      ? `<rect width="${width}" height="${height}" fill="${theme.backgroundColor}"/>`
      : `<rect data-layer="scrim" width="${width}" height="${height}" fill="${theme.backgroundColor}" fill-opacity="${Math.min(1, Math.max(0, scrim))}"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    base +
    graphic +
    `</svg>`
  );
}
