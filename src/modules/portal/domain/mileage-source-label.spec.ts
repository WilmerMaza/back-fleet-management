/**
 * Etiquetas de origen de kilometraje en portal.
 */
import { describe, expect, it } from 'vitest';
import { portalMileageSourceLabel } from './mileage-source-label.js';

describe('portalMileageSourceLabel', () => {
  it('mapea orígenes del modelo', () => {
    expect(portalMileageSourceLabel('SERVICE_ORDER')).toBe('Servicio');
    expect(portalMileageSourceLabel('MANUAL')).toBe('Actualización manual');
    expect(portalMileageSourceLabel('IMPORT')).toBe('Importación');
  });

  it('fallback genérico', () => {
    expect(portalMileageSourceLabel('OTHER')).toBe('Registro');
  });
});
