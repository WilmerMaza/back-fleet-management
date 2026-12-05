/**
 * Normalización de placa y documento para el lookup público del portal.
 *
 * Debe coincidir en espíritu con el front (`normalizeVehiclePlate` / códigos).
 */

/** Placa canónica: mayúsculas sin espacios ni guiones. */
export function normalizePortalPlate(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, '');
}

/** Documento / NIT: mayúsculas, solo alfanumérico (sin guiones ni puntos). */
export function normalizePortalDocument(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function isValidPortalPlate(value: string): boolean {
  const plate = normalizePortalPlate(value);
  return plate.length >= 5 && plate.length <= 10;
}

export function isValidPortalDocument(value: string): boolean {
  const doc = normalizePortalDocument(value);
  return doc.length >= 5 && doc.length <= 20;
}

/** Compara documento de entrada con documentNumber o nit persistidos. */
export function documentMatchesStored(
  inputNormalized: string,
  documentNumber: string | null | undefined,
  nit: string | null | undefined,
): boolean {
  if (!inputNormalized) {
    return false;
  }
  const candidates = [documentNumber, nit]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map(normalizePortalDocument);
  return candidates.includes(inputNormalized);
}
