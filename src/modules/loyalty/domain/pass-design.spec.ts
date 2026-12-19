/**
 * Pruebas del borrador / versión publicada del diseño de tarjeta.
 */
import { describe, expect, it } from 'vitest';
import {
  hasUnpublishedChanges,
  normalizeStampIcon,
  parsePassDesignSnapshot,
  snapshotFromDraft,
} from './pass-design.js';

const draft = {
  backgroundColor: '#0F5B5B',
  foregroundColor: '#FFFFFF',
  labelColor: '#FFFFFF',
  stampColor: '#19C3B1',
  stampPendingColor: null,
  stampIcon: 'star' as const,
  logoUrl: null,
  stripUrl: 'https://cdn.example/strip.jpg',
  headerText: 'Cambio de aceite',
  secondaryText: null,
  organizationName: 'Lubricantes del Norte',
};

describe('normalizeStampIcon', () => {
  it('traduce los valores anteriores a la migración', () => {
    expect(normalizeStampIcon('check')).toBe('circle');
    expect(normalizeStampIcon('oil_drop')).toBe('drop');
  });

  it('cae a círculo con valores desconocidos', () => {
    expect(normalizeStampIcon('rocket')).toBe('circle');
    expect(normalizeStampIcon(null)).toBe('circle');
  });
});

describe('snapshot publicado', () => {
  it('ida y vuelta por JSON conserva el diseño', () => {
    const json = JSON.parse(JSON.stringify(snapshotFromDraft(draft)));
    expect(parsePassDesignSnapshot(json)).toEqual(draft);
  });

  it('rechaza instantáneas incompletas en vez de romper el pase', () => {
    expect(parsePassDesignSnapshot(null)).toBeNull();
    expect(parsePassDesignSnapshot([])).toBeNull();
    expect(parsePassDesignSnapshot({ backgroundColor: '#000000' })).toBeNull();
  });
});

describe('hasUnpublishedChanges', () => {
  it('detecta borrador por delante de lo publicado', () => {
    expect(hasUnpublishedChanges(3, 2)).toBe(true);
    expect(hasUnpublishedChanges(3, 3)).toBe(false);
    expect(hasUnpublishedChanges(1, null)).toBe(true);
  });
});
