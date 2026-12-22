/**
 * Emisión de pases Apple / Google (sin Prisma en el contrato).
 */
import type { StampIconName } from '../../domain/pass-design.js';

export type WalletProviderKind = 'APPLE' | 'GOOGLE';

/** Diseño ya resuelto (versión publicada + marca del negocio) que pintan los proveedores. */
export interface WalletCardDesign {
  backgroundColor: string;
  /** Valores de texto (Apple `foregroundColor`). */
  foregroundColor: string;
  /** Etiquetas (Apple `labelColor`). */
  labelColor: string;
  /** Sello completado; null = acento por defecto del renderizador. */
  stampColor: string | null;
  /** Sello pendiente; null = derivado del fondo. */
  stampPendingColor: string | null;
  stampIcon: StampIconName;
  /** Logo horizontal del negocio (marca blanca). */
  brandLogoUrl: string | null;
  /** Isotipo cuadrado del negocio (marca blanca). */
  brandSymbolUrl: string | null;
  /** Foto de fondo de los sellos (almacenamiento propio). */
  stripUrl: string | null;
  headerText: string | null;
  secondaryText: string | null;
  organizationName: string;
  /** Revisión publicada; versiona las URLs de imágenes públicas. */
  revision: number;
}

export interface WalletCardSnapshot {
  businessId: string;
  businessName: string;
  cardId: string;
  programId: string;
  programName: string;
  customerLabel: string;
  /** Cédula / NIT normalizado que codifica el QR; vacío = pase sin QR. */
  customerScanCode: string;
  visitsInCycle: number;
  visitsRequired: number;
  visitsNeeded: number;
  currentCycle: number;
  totalVisits: number;
  rewardTitle: string | null;
  design: WalletCardDesign;
}

export interface IssuedWalletPass {
  serialNumber: string;
  installUrl: string;
  externalObjectId: string | null;
  authenticationTokenPlain: string;
}

export interface WalletPassIssuerPort {
  issueApple(snapshot: WalletCardSnapshot, serialNumber: string): Promise<IssuedWalletPass>;
  issueGoogle(snapshot: WalletCardSnapshot, serialNumber: string): Promise<IssuedWalletPass>;
}
