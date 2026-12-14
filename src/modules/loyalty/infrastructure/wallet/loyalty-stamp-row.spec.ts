/**
 * Tests del render de sellos para Google Wallet LoyaltyObject.
 */
import { describe, expect, it } from 'vitest';
import {
  LOYALTY_STAMP_EMPTY,
  LOYALTY_STAMP_FILLED,
  LOYALTY_STAMP_VISUAL_MAX,
  buildStampRow,
} from './loyalty-stamp-row.js';

describe('buildStampRow', () => {
  it('muestra sellos vacíos al inicio del ciclo', () => {
    const { row, caption } = buildStampRow(0, 8);
    expect(row).toBe(
      Array.from({ length: 8 }, () => LOYALTY_STAMP_EMPTY).join(' '),
    );
    expect(caption).toContain('Faltan 8 sellos');
  });

  it('mezcla llenos y vacíos según progreso', () => {
    const { row, caption } = buildStampRow(3, 8);
    const parts = row.split(' ');
    expect(parts).toHaveLength(8);
    expect(parts.slice(0, 3).every((c) => c === LOYALTY_STAMP_FILLED)).toBe(true);
    expect(parts.slice(3).every((c) => c === LOYALTY_STAMP_EMPTY)).toBe(true);
    expect(caption).toContain('Faltan 5 sellos');
  });

  it('usa singular cuando falta un sello', () => {
    const { caption } = buildStampRow(7, 8);
    expect(caption).toBe('Falta 1 sello para el premio.');
  });

  it('celebra ciclo completo', () => {
    const { row, caption } = buildStampRow(8, 8);
    expect(row.split(' ').every((c) => c === LOYALTY_STAMP_FILLED)).toBe(true);
    expect(caption).toContain('Ciclo completo');
  });

  it('no dibuja más de LOYALTY_STAMP_VISUAL_MAX y anota overflow', () => {
    const required = LOYALTY_STAMP_VISUAL_MAX + 3;
    const { row, caption } = buildStampRow(2, required);
    expect(row.split(' ')).toHaveLength(LOYALTY_STAMP_VISUAL_MAX);
    expect(caption).toContain('+3 no mostrados');
  });

  it('tolera required inválido como mínimo 1', () => {
    const { row } = buildStampRow(0, 0);
    expect(row).toBe(LOYALTY_STAMP_EMPTY);
  });
});
