/**
 * Puerto de persistencia del módulo de fidelización.
 */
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
  stampIcon: string;
  logoUrl: string | null;
  stripUrl: string | null;
  headerText: string | null;
  secondaryText: string | null;
  organizationName: string | null;
  rewardDescriptionTemplate: string | null;
  updatedAt: Date;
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
  /** No toca `stripUrl`: la foto de fondo solo cambia con `setPassDesignStripUrl`. */
  upsertPassDesign(
    businessId: string,
    programId: string,
    data: Omit<LoyaltyPassDesignRecord, 'id' | 'programId' | 'updatedAt' | 'stripUrl'>,
  ): Promise<LoyaltyPassDesignRecord>;
  /** Fija o quita la foto de fondo; devuelve la URL anterior para descartarla. */
  setPassDesignStripUrl(
    businessId: string,
    programId: string,
    stripUrl: string | null,
  ): Promise<{ saved: LoyaltyPassDesignRecord; previousUrl: string | null }>;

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
