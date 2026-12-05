/**
 * Etiquetas de origen de kilometraje visibles en el portal (sin jerga interna).
 */

const LABELS: Record<string, string> = {
  SERVICE_ORDER: 'Servicio',
  MANUAL: 'Actualización manual',
  IMPORT: 'Importación',
};

export function portalMileageSourceLabel(source: string): string {
  return LABELS[source] ?? 'Registro';
}
