/**
 * Emisión de pases Apple / Google (sin Prisma en el contrato).
 */
export type WalletProviderKind = 'APPLE' | 'GOOGLE';

export interface WalletCardSnapshot {
  businessId: string;
  businessName: string;
  cardId: string;
  programId: string;
  programName: string;
  customerLabel: string;
  visitsInCycle: number;
  visitsRequired: number;
  visitsNeeded: number;
  currentCycle: number;
  totalVisits: number;
  rewardTitle: string | null;
  design: {
    backgroundColor: string;
    foregroundColor: string;
    labelColor: string;
    stampIcon: string;
    logoUrl: string | null;
    /** Foto de fondo del hero de sellos (almacenamiento propio). */
    stripUrl: string | null;
    headerText: string | null;
    secondaryText: string | null;
    organizationName: string | null;
  } | null;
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
