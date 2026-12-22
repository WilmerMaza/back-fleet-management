/**
 * Presenters HTTP del módulo loyalty.
 */
import type {
  LoyaltyCardLookupRecord,
  LoyaltyCardRecord,
  LoyaltyEnrollmentRecord,
  LoyaltyPassDesignRecord,
  LoyaltyProgramRecord,
  LoyaltyRewardRecord,
  LoyaltyVisitRecord,
} from '../application/ports/loyalty.repository.port.js';
import type { ProgramPublicationView } from '../application/pass-design-publication.use-cases.js';
import { hasUnpublishedChanges } from '../domain/pass-design.js';

export function presentProgram(row: LoyaltyProgramRecord) {
  return {
    id: row.id,
    businessId: row.businessId,
    name: row.name,
    description: row.description,
    visitsRequired: row.visitsRequired,
    status: row.status,
    repeatable: row.repeatable,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
    rewardTitle: row.rewardTitle,
    rewardDescription: row.rewardDescription,
    passDesign: row.passDesign ? presentPassDesign(row.passDesign) : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function presentPassDesign(row: LoyaltyPassDesignRecord) {
  return {
    id: row.id,
    programId: row.programId,
    backgroundColor: row.backgroundColor,
    foregroundColor: row.foregroundColor,
    labelColor: row.labelColor,
    stampColor: row.stampColor,
    stampPendingColor: row.stampPendingColor,
    stampIcon: row.stampIcon,
    logoUrl: row.logoUrl,
    stripUrl: row.stripUrl,
    headerText: row.headerText,
    secondaryText: row.secondaryText,
    organizationName: row.organizationName,
    rewardDescriptionTemplate: row.rewardDescriptionTemplate,
    revision: row.revision,
    publishedRevision: row.publishedRevision,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    hasUnpublishedChanges: hasUnpublishedChanges(row.revision, row.publishedRevision),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function presentPublication(view: ProgramPublicationView) {
  return {
    revision: view.revision,
    publishedRevision: view.publishedRevision,
    publishedAt: view.publishedAt?.toISOString() ?? null,
    hasUnpublishedChanges: view.hasUnpublishedChanges,
    activeEnrollments: view.activeEnrollments,
    activeCards: view.activeCards,
    providers: view.providers.map((p) => ({
      ...p,
      lastSyncedAt: p.lastSyncedAt?.toISOString() ?? null,
    })),
    recentErrors: view.recentErrors.map((e) => ({
      ...e,
      updatedAt: e.updatedAt.toISOString(),
    })),
  };
}

export function presentEnrollment(row: LoyaltyEnrollmentRecord) {
  return {
    id: row.id,
    businessId: row.businessId,
    programId: row.programId,
    customerId: row.customerId,
    status: row.status,
    enrolledAt: row.enrolledAt.toISOString(),
    enrolledByUserId: row.enrolledByUserId,
    source: row.source,
    cardId: row.cardId,
  };
}

export function presentCard(row: LoyaltyCardRecord) {
  return {
    id: row.id,
    businessId: row.businessId,
    enrollmentId: row.enrollmentId,
    programId: row.programId,
    customerId: row.customerId,
    status: row.status,
    currentCycle: row.currentCycle,
    visitsInCycle: row.visitsInCycle,
    totalVisits: row.totalVisits,
    visitsRequired: row.visitsRequired,
    visitsNeeded: Math.max(row.visitsRequired - row.visitsInCycle, 0),
    lastVisitAt: row.lastVisitAt?.toISOString() ?? null,
    programName: row.programName,
    programStatus: row.programStatus,
    repeatable: row.repeatable,
  };
}

export function presentCardLookup(row: LoyaltyCardLookupRecord) {
  return {
    customer: row.customer,
    cards: row.cards.map(presentCard),
  };
}

export function presentVisit(row: LoyaltyVisitRecord) {
  return {
    id: row.id,
    businessId: row.businessId,
    cardId: row.cardId,
    cycle: row.cycle,
    visitNumber: row.visitNumber,
    status: row.status,
    occurredAt: row.occurredAt.toISOString(),
    recordedByUserId: row.recordedByUserId,
    source: row.source,
    idempotencyKey: row.idempotencyKey,
    voidedAt: row.voidedAt?.toISOString() ?? null,
    voidedByUserId: row.voidedByUserId,
    voidReason: row.voidReason,
  };
}

export function presentReward(row: LoyaltyRewardRecord) {
  return {
    id: row.id,
    businessId: row.businessId,
    cardId: row.cardId,
    cycle: row.cycle,
    status: row.status,
    title: row.title,
    description: row.description,
    issuedAt: row.issuedAt.toISOString(),
    redeemedAt: row.redeemedAt?.toISOString() ?? null,
    redeemedByUserId: row.redeemedByUserId,
    redeemNotes: row.redeemNotes,
  };
}
