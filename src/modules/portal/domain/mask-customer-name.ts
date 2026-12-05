/**
 * Enmascara el nombre del cliente para la ficha pública del portal.
 */

export function maskCustomerDisplayName(input: {
  type: 'PERSON' | 'COMPANY';
  firstName?: string | null;
  lastName?: string | null;
  tradeName?: string | null;
  legalName?: string | null;
}): string {
  if (input.type === 'COMPANY') {
    const name = (input.tradeName || input.legalName || 'Empresa').trim();
    if (name.length <= 4) {
      return `${name[0] ?? '*'}***`;
    }
    return `${name.slice(0, 3)}…`;
  }
  const first = (input.firstName ?? '').trim();
  const last = (input.lastName ?? '').trim();
  if (!first && !last) {
    return 'Cliente';
  }
  const lastInitial = last ? `${last[0]?.toUpperCase()}.` : '';
  return [first, lastInitial].filter(Boolean).join(' ');
}
