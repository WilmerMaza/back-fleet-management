/**
 * SVG determinista de sellos para el heroImage de Google Wallet.
 *
 * Wallet no dibuja círculos: esta imagen es la franja visual del pase.
 * Medida oficial del hero: 1032×812.
 */

export const STAMP_HERO_WIDTH = 1032;
export const STAMP_HERO_HEIGHT = 812;

const DEFAULT_BACKGROUND = '#0F5B5B';
const DEFAULT_FILLED = '#19C3B1';
const DEFAULT_CHECK = '#FFFFFF';

export interface StampTheme {
  backgroundColor: string;
  filledColor: string;
  emptyColor: string;
  checkColor: string;
  /** Texto sobre el fondo (contador). Distinto del check, que va sobre el sello. */
  captionColor: string;
}

export interface StampThemeInput {
  backgroundColor?: string | null;
  filledColor?: string | null;
  checkColor?: string | null;
}

export type StampHeroPlan =
  | {
      kind: 'circles';
      required: number;
      filled: number;
      radius: number;
    }
  | {
      kind: 'compact';
      required: number;
      filled: number;
    };

function clampCount(visitsInCycle: number, visitsRequired: number): {
  required: number;
  filled: number;
} {
  const required = Math.max(1, Math.floor(visitsRequired) || 1);
  const filled = Math.min(Math.max(0, Math.floor(visitsInCycle) || 0), required);
  return { required, filled };
}

function preferredRadius(count: number): number {
  if (count <= 5) return 86;
  if (count <= 8) return 58;
  return 44;
}

/** Encaja el radio para que la fila no se salga del margen. */
function fitRadius(count: number): number {
  const pad = 72;
  const preferred = preferredRadius(count);
  const gap = Math.round(preferred * 0.42);
  const available = STAMP_HERO_WIDTH - pad * 2 - gap * Math.max(0, count - 1);
  const maxRadius = available / count / 2;
  return Math.max(18, Math.min(preferred, maxRadius));
}

/**
 * 1–10 visitas: un círculo por visita. Más de 10: barra y contador,
 * para no pintar círculos ilegibles.
 */
export function planStampHero(
  visitsInCycle: number,
  visitsRequired: number,
): StampHeroPlan {
  const { required, filled } = clampCount(visitsInCycle, visitsRequired);
  if (required > 10) {
    return { kind: 'compact', required, filled };
  }
  return {
    kind: 'circles',
    required,
    filled,
    radius: Math.round(fitRadius(required) * 10) / 10,
  };
}

function parseHex(value: string | null | undefined): string | null {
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

function contrast(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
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

/**
 * Colores del programa, con fallback y contraste mínimo entre fondo, sello y check.
 */
export function resolveStampTheme(input: StampThemeInput | null | undefined): StampTheme {
  const backgroundColor = parseHex(input?.backgroundColor) ?? DEFAULT_BACKGROUND;
  let filledColor = parseHex(input?.filledColor) ?? DEFAULT_FILLED;
  if (contrast(filledColor, backgroundColor) < 2) {
    filledColor = contrast(DEFAULT_FILLED, backgroundColor) >= 2 ? DEFAULT_FILLED : '#FFFFFF';
  }
  let checkColor = parseHex(input?.checkColor) ?? DEFAULT_CHECK;
  if (contrast(checkColor, filledColor) < 2.5) {
    checkColor = contrast('#FFFFFF', filledColor) >= contrast('#0F172A', filledColor)
      ? '#FFFFFF'
      : '#0F172A';
  }
  const emptyColor = mix(backgroundColor, '#FFFFFF', 0.42);
  const captionColor = contrast('#FFFFFF', backgroundColor) >= contrast('#0F172A', backgroundColor)
    ? '#FFFFFF'
    : '#0F172A';
  return { backgroundColor, filledColor, emptyColor, checkColor, captionColor };
}

function checkPath(radius: number): string {
  const w = radius * 0.16;
  return `<path d="M ${-radius * 0.38} ${radius * 0.02} L ${-radius * 0.08} ${radius * 0.32} L ${radius * 0.42} ${-radius * 0.28}" fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

export type StampIcon = 'check' | 'oil_drop';

function oilDropPath(radius: number): string {
  const r = radius;
  return (
    `M 0 ${-r * 0.95} ` +
    `C ${r * 0.62} ${-r * 0.42} ${r * 0.82} ${r * 0.02} ${r * 0.82} ${r * 0.28} ` +
    `C ${r * 0.82} ${r * 0.72} ${r * 0.46} ${r} 0 ${r} ` +
    `C ${-r * 0.46} ${r} ${-r * 0.82} ${r * 0.72} ${-r * 0.82} ${r * 0.28} ` +
    `C ${-r * 0.82} ${r * 0.02} ${-r * 0.62} ${-r * 0.42} 0 ${-r * 0.95} Z`
  );
}

function circlesSvg(
  plan: Extract<StampHeroPlan, { kind: 'circles' }>,
  theme: StampTheme,
  icon: StampIcon,
): string {
  const gap = Math.round(plan.radius * 0.42);
  const diameter = plan.radius * 2;
  const rowWidth = plan.required * diameter + (plan.required - 1) * gap;
  const startX = (STAMP_HERO_WIDTH - rowWidth) / 2 + plan.radius;
  const cy = 390;
  const parts: string[] = [];
  for (let i = 0; i < plan.required; i += 1) {
    const cx = startX + i * (diameter + gap);
    const filled = i < plan.filled;
    if (icon === 'oil_drop') {
      const drop = oilDropPath(plan.radius);
      parts.push(
        filled
          ? `<g data-state="filled" transform="translate(${cx} ${cy})"><path d="${drop}" fill="${theme.filledColor}"/></g>`
          : `<g data-state="empty" transform="translate(${cx} ${cy})"><path d="${drop}" fill="none" stroke="${theme.emptyColor}" stroke-width="8"/></g>`,
      );
      continue;
    }
    if (filled) {
      parts.push(
        `<g data-state="filled" transform="translate(${cx} ${cy})" fill="${theme.filledColor}" stroke="${theme.checkColor}">` +
          `<circle r="${plan.radius}" fill="${theme.filledColor}" stroke="none"/>` +
          checkPath(plan.radius) +
          `</g>`,
      );
    } else {
      parts.push(
        `<circle data-state="empty" cx="${cx}" cy="${cy}" r="${plan.radius - 6}" fill="none" stroke="${theme.emptyColor}" stroke-width="10"/>`,
      );
    }
  }
  return parts.join('');
}

function compactSvg(plan: Extract<StampHeroPlan, { kind: 'compact' }>, theme: StampTheme): string {
  const x = 96;
  const y = 340;
  const width = STAMP_HERO_WIDTH - 192;
  const height = 72;
  const ratio = plan.required === 0 ? 0 : plan.filled / plan.required;
  const fillWidth = Math.max(0, Math.round(width * ratio));
  return (
    `<rect data-state="track" x="${x}" y="${y}" width="${width}" height="${height}" rx="36" fill="${theme.emptyColor}"/>` +
    (fillWidth > 0
      ? `<rect data-state="bar" x="${x}" y="${y}" width="${fillWidth}" height="${height}" rx="36" fill="${theme.filledColor}"/>`
      : '') +
    `<text x="${STAMP_HERO_WIDTH / 2}" y="500" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="54" font-weight="700" fill="${theme.captionColor}">${plan.filled} / ${plan.required}</text>`
  );
}

export interface StampHeroOptions {
  /**
   * Opacidad del velo del color de fondo cuando hay foto debajo. Sin valor,
   * el fondo es sólido. El SVG nunca embebe la foto: la compone sharp.
   */
  scrimOpacity?: number;
}

/** SVG completo del hero. Sin datos personales ni códigos. */
export function buildStampHeroSvg(
  plan: StampHeroPlan,
  theme: StampTheme,
  icon: StampIcon = 'check',
  options: StampHeroOptions = {},
): string {
  const graphic = plan.kind === 'circles' ? circlesSvg(plan, theme, icon) : compactSvg(plan, theme);
  const scrim = options.scrimOpacity;
  const base =
    scrim === undefined
      ? `<rect width="${STAMP_HERO_WIDTH}" height="${STAMP_HERO_HEIGHT}" fill="${theme.backgroundColor}"/>`
      : `<rect data-layer="scrim" width="${STAMP_HERO_WIDTH}" height="${STAMP_HERO_HEIGHT}" fill="${theme.backgroundColor}" fill-opacity="${Math.min(1, Math.max(0, scrim))}"/>`;
  // Sin texto en la fila de círculos: en el runtime de Vercel no hay fuente
  // y los dígitos salen como cajas. El contador ya vive en loyaltyPoints.
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${STAMP_HERO_WIDTH}" height="${STAMP_HERO_HEIGHT}" viewBox="0 0 ${STAMP_HERO_WIDTH} ${STAMP_HERO_HEIGHT}">` +
    base +
    graphic +
    `</svg>`
  );
}
