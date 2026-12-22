/**
 * Código que identifica la tarjeta en la cabina: la cédula o NIT del cliente.
 *
 * El QR del pase lleva el documento normalizado y el operador puede escribirlo
 * a mano con puntos, guiones o espacios; ambos caminos comparan la misma forma
 * canónica (solo letras y dígitos, en mayúscula).
 *
 * El texto visible bajo el QR va enmascarado: el pase se muestra en pantallas
 * y no debe exponer el número de identificación completo.
 */

const NON_ALPHANUMERIC = /[^0-9A-Z]/g;

/** Longitud máxima aceptada en la búsqueda (documentos colombianos + margen). */
export const CARD_SCAN_CODE_MAX_LENGTH = 40;

/** `"1.234.567-8 "` → `"12345678"`; vacío si no queda nada útil. */
export function normalizeCustomerDocument(raw: string | null | undefined): string {
  return (raw ?? '').toUpperCase().replace(NON_ALPHANUMERIC, '');
}

/** `"1234567890"` → `"•••• 7890"`; documentos de 4 o menos caracteres se ocultan completos. */
export function maskCustomerDocument(normalized: string): string {
  if (!normalized) {
    return '';
  }
  const visible = normalized.length > 4 ? normalized.slice(-4) : '';
  return visible ? `•••• ${visible}` : '••••';
}

/** Documento con el que se identifica al cliente en la cabina (persona: documento; empresa: NIT). */
export function customerScanCode(customer: {
  type: string;
  documentNumber: string | null;
  nit: string | null;
}): string {
  const raw = customer.type === 'COMPANY' ? customer.nit : customer.documentNumber;
  return normalizeCustomerDocument(raw ?? customer.documentNumber ?? customer.nit);
}
