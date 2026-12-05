/**
 * Normalización de nombre de proveedor para unicidad por negocio.
 */
export function normalizeSupplierName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es-CO');
}

export function isValidSupplierName(value: string): boolean {
  const normalized = normalizeSupplierName(value);
  return normalized.length >= 1 && normalized.length <= 180;
}

/** NIT / código: mayúsculas, sin espacios internos superfluos. Vacío → null. */
export function normalizeSupplierNit(value: string | null | undefined): string | null {
  if (value == null) {
    return null;
  }
  const cleaned = value.trim().replace(/\s+/g, '').toUpperCase();
  return cleaned.length > 0 ? cleaned : null;
}
