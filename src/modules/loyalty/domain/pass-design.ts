/**
 * Reglas del diseño de tarjeta: iconos de sello, borrador y versión publicada.
 *
 * El borrador vive en las columnas del diseño y cambia con cada guardado.
 * Wallet (emisión, sync tras visita, hero público, logo) lee solo la
 * instantánea publicada; así guardar nunca altera las tarjetas emitidas y
 * publicar es una acción explícita.
 *
 * Los iconos se guardan como nombre, no como imagen: el renderizador los
 * dibuja por visita para cada proveedor.
 */

export const STAMP_ICONS = ['circle', 'drop', 'star', 'heart', 'cup', 'gift'] as const;
export type StampIconName = (typeof STAMP_ICONS)[number];

/** Valores anteriores a la migración de publicación. */
const LEGACY_STAMP_ICONS: Record<string, StampIconName> = {
  check: 'circle',
  oil_drop: 'drop',
};

export function normalizeStampIcon(value: string | null | undefined): StampIconName {
  const raw = (value ?? '').trim();
  if ((STAMP_ICONS as readonly string[]).includes(raw)) {
    return raw as StampIconName;
  }
  return LEGACY_STAMP_ICONS[raw] ?? 'circle';
}

export interface PassDesignSnapshot {
  backgroundColor: string;
  foregroundColor: string;
  labelColor: string;
  stampColor: string | null;
  stampPendingColor: string | null;
  stampIcon: StampIconName;
  logoUrl: string | null;
  stripUrl: string | null;
  headerText: string | null;
  secondaryText: string | null;
  organizationName: string | null;
}

export type PassDesignDraft = PassDesignSnapshot;

export function snapshotFromDraft(draft: PassDesignDraft): PassDesignSnapshot {
  return {
    backgroundColor: draft.backgroundColor,
    foregroundColor: draft.foregroundColor,
    labelColor: draft.labelColor,
    stampColor: draft.stampColor,
    stampPendingColor: draft.stampPendingColor,
    stampIcon: normalizeStampIcon(draft.stampIcon),
    logoUrl: draft.logoUrl,
    stripUrl: draft.stripUrl,
    headerText: draft.headerText,
    secondaryText: draft.secondaryText,
    organizationName: draft.organizationName,
  };
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

/**
 * Lee la instantánea guardada en JSON. Datos corruptos o incompletos
 * devuelven `null` y el llamador cae al borrador en vez de romper el pase.
 */
export function parsePassDesignSnapshot(value: unknown): PassDesignSnapshot | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const raw = value as Record<string, unknown>;
  const backgroundColor = stringOrNull(raw['backgroundColor']);
  const foregroundColor = stringOrNull(raw['foregroundColor']);
  const labelColor = stringOrNull(raw['labelColor']);
  if (!backgroundColor || !foregroundColor || !labelColor) {
    return null;
  }
  return {
    backgroundColor,
    foregroundColor,
    labelColor,
    stampColor: stringOrNull(raw['stampColor']),
    stampPendingColor: stringOrNull(raw['stampPendingColor']),
    stampIcon: normalizeStampIcon(stringOrNull(raw['stampIcon'])),
    logoUrl: stringOrNull(raw['logoUrl']),
    stripUrl: stringOrNull(raw['stripUrl']),
    headerText: stringOrNull(raw['headerText']),
    secondaryText: stringOrNull(raw['secondaryText']),
    organizationName: stringOrNull(raw['organizationName']),
  };
}

export function hasUnpublishedChanges(revision: number, publishedRevision: number | null): boolean {
  return publishedRevision === null || publishedRevision < revision;
}
