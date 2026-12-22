/**
 * Puerto de persistencia del módulo de fidelización.
 */
import type { PassDesignSnapshot, StampIconName } from '../../domain/pass-design.js';
import type { TransactionClient } from './unit-of-work.js';

export type LoyaltyProgramStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';

export type LoyaltyProgramRecord = {
  id: string;
  businessId: string;
  name: string;
  description: string | null;
  visitsRequired: number;
  status: LoyaltyProgramStatus;
  repeatable: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  rewardTitle: string | null;
  rewardDescription: string | null;
  passDesign: LoyaltyPassDesignRecord | null;
};

export type LoyaltyPassDesignRecord = {
  id: string;
  programId: string;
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
  rewardDescriptionTemplate: string | null;
  revision: number;
  publishedRevision: number | null;
  publishedAt: Date | null;
  published: PassDesignSnapshot | null;
  updatedAt: Date;
};

export type PassDesignDraftInput = Omit<
  LoyaltyPassDesignRecord,
  'id' | 'programId' | 'updatedAt' | 'stripUrl' | 'revision' | 'publishedRevision' | 'publishedAt' | 'published'
>;

export type WalletPassSyncState = 'PENDING' | 'SYNCED' | 'FAILED';

export type ProgramPublicationStats = {
  activeEnrollments: number;
  activeCards: number;
  passes: Array<{
    provider: 'APPLE' | 'GOOGLE';
    syncStatus: WalletPassSyncState;
    count: number;
    lastSyncedAt: Date | null;
  }>;
  recentErrors: Array<{
    passId: string;
    provider: 'APPLE' | 'GOOGLE';
    syncError: string | null;
    updatedAt: Date;
  }>;
};

export type LoyaltyCardRecord = {
  id: string;
  businessId: string;
  enrollmentId: string;
  programId: string;
  customerId: string;
  status: string;
  currentCycle: number;
  visitsInCycle: number;
  totalVisits: number;
  lastVisitAt: Date | null;
  visitsRequired: number;
  programName: string;
  programStatus: LoyaltyProgramStatus;
  repeatable: boolean;
};

export type LoyaltyEnrollmentRecord = {
  id: string;
  businessId: string;
  programId: string;
  customerId: string;
  status: string;
  enrolledAt: Date;
  enrolledByUserId: string;
  source: string | null;
  cardId: string;
};

export type LoyaltyVisitRecord = {
  id: string;
  businessId: string;
  cardId: string;
  cycle: number;
  visitNumber: number;
  status: string;
  occurredAt: Date;
  recordedByUserId: string;
  source: string | null;
  idempotencyKey: string;
  voidedAt: Date | null;
  voidedByUserId: string | null;
  voidReason: string | null;
};

export type LoyaltyRewardRecord = {
  id: string;
  businessId: string;
  cardId: string;
  cycle: number;
  status: string;
  title: string;
  description: string | null;
  issuedAt: Date;
  redeemedAt: Date | null;
  redeemedByUserId: string | null;
  redeemNotes: string | null;
};

/** Cliente encontrado por documento en la cabina, con sus tarjetas activas. */
export type LoyaltyCardLookupRecord = {
  customer: {
    id: string;
    type: 'PERSON' | 'COMPANY';
    displayName: string;
    documentType: string | null;
    documentNumber: string | null;
    nit: string | null;
  };
  cards: LoyaltyCardRecord[];
};

export type RecordVisitResult = {
  visit: LoyaltyVisitRecord;
  card: LoyaltyCardRecord;
  reward: LoyaltyRewardRecord | null;
  replayed: boolean;
};

export interface LoyaltyRepositoryPort {
  listPrograms(
    businessId: string,
    query?: { status?: LoyaltyProgramStatus; search?: string },
  ): Promise<LoyaltyProgramRecord[]>;
  findProgram(businessId: string, programId: string): Promise<LoyaltyProgramRecord | null>;
  createProgram(input: {
    businessId: string;
    actorId: string;
    name: string;
    description: string | null;
    visitsRequired: number;
    repeatable: boolean;
    startsAt: Date | null;
    endsAt: Date | null;
    rewardTitle: string;
    rewardDescription: string | null;
  }): Promise<LoyaltyProgramRecord>;
  updateProgram(
    businessId: string,
    programId: string,
    actorId: string,
    data: Partial<{
      name: string;
      description: string | null;
      visitsRequired: number;
      repeatable: boolean;
      startsAt: Date | null;
      endsAt: Date | null;
      rewardTitle: string;
      rewardDescription: string | null;
    }>,
  ): Promise<LoyaltyProgramRecord>;
  changeProgramStatus(
    businessId: string,
    programId: string,
    actorId: string,
    status: LoyaltyProgramStatus,
  ): Promise<LoyaltyProgramRecord>;
  /**
   * Guarda el borrador y sube `revision`. No toca `stripUrl` (tiene su propio
   * endpoint) ni la versión publicada.
   */
  upsertPassDesign(
    businessId: string,
    programId: string,
    data: PassDesignDraftInput,
  ): Promise<LoyaltyPassDesignRecord>;
  /**
   * Fija o quita la foto del borrador y sube `revision`. Devuelve la URL
   * anterior para que el llamador decida si puede descartarla.
   */
  setPassDesignStripUrl(
    businessId: string,
    programId: string,
    stripUrl: string | null,
  ): Promise<{ saved: LoyaltyPassDesignRecord; previousUrl: string | null }>;
  /**
   * Copia el borrador a la versión publicada si `expectedRevision` sigue
   * siendo la actual (si no, el borrador cambió en otra pestaña) y marca los
   * pases vigentes del programa como PENDING, todo en una transacción.
   */
  publishPassDesign(input: {
    businessId: string;
    programId: string;
    actorId: string;
    expectedRevision: number;
  }): Promise<{ saved: LoyaltyPassDesignRecord; previousPublished: PassDesignSnapshot | null; affectedPasses: number }>;
  programPublicationStats(businessId: string, programId: string): Promise<ProgramPublicationStats>;
  /** Pases vigentes (no revocados, tarjeta activa) del programa en esos estados, más antiguos primero. */
  listPassesToSync(
    businessId: string,
    programId: string,
    statuses: WalletPassSyncState[],
    limit: number,
  ): Promise<Array<{ id: string }>>;

  customerExists(businessId: string, customerId: string): Promise<boolean>;
  enrollCustomer(input: {
    businessId: string;
    programId: string;
    customerId: string;
    actorId: string;
    source: string | null;
  }): Promise<LoyaltyEnrollmentRecord>;
  listCustomerEnrollments(
    businessId: string,
    customerId: string,
  ): Promise<LoyaltyEnrollmentRecord[]>;

  findCard(businessId: string, cardId: string): Promise<LoyaltyCardRecord | null>;
  /**
   * Clientes del negocio cuyo documento o NIT coincide con `normalizedDocument`
   * (solo letras y dígitos, mayúscula) y sus tarjetas activas.
   */
  findCardsByCustomerDocument(
    businessId: string,
    normalizedDocument: string,
  ): Promise<LoyaltyCardLookupRecord[]>;
  listVisits(
    businessId: string,
    cardId: string,
    page: number,
    pageSize: number,
  ): Promise<{ items: LoyaltyVisitRecord[]; total: number }>;
  listRewards(businessId: string, cardId: string): Promise<LoyaltyRewardRecord[]>;

  recordVisit(
    input: {
      businessId: string;
      cardId: string;
      actorId: string;
      idempotencyKey: string;
      source: string | null;
      occurredAt: Date;
    },
    tx?: TransactionClient,
  ): Promise<RecordVisitResult>;
  voidVisit(
    input: {
      businessId: string;
      visitId: string;
      actorId: string;
      reason: string;
    },
    tx?: TransactionClient,
  ): Promise<{ visit: LoyaltyVisitRecord; card: LoyaltyCardRecord }>;
  redeemReward(
    input: {
      businessId: string;
      rewardId: string;
      actorId: string;
      notes: string | null;
    },
    tx?: TransactionClient,
  ): Promise<LoyaltyRewardRecord>;
}
