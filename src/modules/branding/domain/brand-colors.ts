/**
 * Reglas de color de la marca blanca (contrato 27).
 *
 * Normaliza hex a `#RRGGBB` y exige contraste WCAG AA con el texto que el
 * design system pinta encima: blanco sobre el primario (botones) y tinta
 * `#0F172A` sobre el acento. El front aplica la misma regla
 * (`fleet-management/src/app/core/branding/brand-palette.ts`); aquí se
 * revalida porque el cliente no es confiable.
 */

export const KONTI_PRIMARY_COLOR = '#0F5B5B';
export const KONTI_ACCENT_COLOR = '#19C3B1';
export const KONTI_SIDEBAR_COLOR = '#0F172A';

const ON_PRIMARY = '#FFFFFF';
const INK = '#0F172A';
const MIN_CONTRAST = 4.5;

export type BrandContrastIssue =
  | 'PRIMARY_LOW_CONTRAST'
  | 'ACCENT_LOW_CONTRAST'
  | 'SIDEBAR_LOW_CONTRAST';

const HEX_PATTERN = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#abc`, `abc`, `#aabbcc` → `#AABBCC`; inválido → `null`. */
export function normalizeHexColor(value: string | null | undefined): string | null {
  const match = HEX_PATTERN.exec((value ?? '').trim());
  if (!match) return null;
  const raw = match[1];
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  return `#${full.toUpperCase()}`;
}

function relativeLuminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
}

/** Relación de contraste WCAG 2.x entre dos colores ya normalizados. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function brandContrastIssues(
  primary: string,
  accent: string,
  sidebar: string = KONTI_SIDEBAR_COLOR,
): BrandContrastIssue[] {
  const issues: BrandContrastIssue[] = [];
  if (contrastRatio(primary, ON_PRIMARY) < MIN_CONTRAST) issues.push('PRIMARY_LOW_CONTRAST');
  if (contrastRatio(accent, INK) < MIN_CONTRAST) issues.push('ACCENT_LOW_CONTRAST');
  if (contrastRatio(sidebar, ON_PRIMARY) < MIN_CONTRAST) issues.push('SIDEBAR_LOW_CONTRAST');
  return issues;
}
