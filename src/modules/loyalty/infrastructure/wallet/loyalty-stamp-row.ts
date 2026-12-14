/**
 * Render de fila de sellos para LoyaltyObject (Google Wallet).
 *
 * Google no tiene grid nativo de sellos; se simulan con unicode en textModulesData.
 */

export const LOYALTY_STAMP_FILLED = '●';
export const LOYALTY_STAMP_EMPTY = '○';
/** Tope visual en Wallet; si el programa pide más, se muestra un resumen. */
export const LOYALTY_STAMP_VISUAL_MAX = 12;

export interface LoyaltyStampRow {
  /** Fila visible, p. ej. `● ● ● ○ ○ ○ ○ ○`. */
  row: string;
  /** Texto auxiliar bajo los sellos. */
  caption: string;
}

/**
 * Construye la fila de sellos llenos/vacíos según progreso del ciclo.
 *
 * Si `visitsRequired` > `LOYALTY_STAMP_VISUAL_MAX`, muestra solo el tope visual
 * y añade `+N` en el caption con los sellos no dibujados.
 */
export function buildStampRow(
  visitsInCycle: number,
  visitsRequired: number,
): LoyaltyStampRow {
  const required = Math.max(1, Math.floor(visitsRequired) || 1);
  const filled = Math.min(Math.max(0, Math.floor(visitsInCycle) || 0), required);
  const visualSlots = Math.min(required, LOYALTY_STAMP_VISUAL_MAX);
  const visualFilled = Math.min(filled, visualSlots);
  const cells: string[] = [];
  for (let i = 0; i < visualSlots; i += 1) {
    cells.push(i < visualFilled ? LOYALTY_STAMP_FILLED : LOYALTY_STAMP_EMPTY);
  }
  const overflow = required - visualSlots;
  const row = cells.join(' ');
  const remaining = Math.max(0, required - filled);
  let caption =
    remaining === 0
      ? '¡Ciclo completo! Reclama tu premio en el taller.'
      : remaining === 1
        ? 'Falta 1 sello para el premio.'
        : `Faltan ${remaining} sellos para el premio.`;
  if (overflow > 0) {
    caption = `${caption} (+${overflow} no mostrados)`;
  }
  return { row, caption };
}
