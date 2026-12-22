/**
 * Adaptador Prisma del dominio de fidelización.
 *
 * Encapsula locks FOR UPDATE sobre loyalty_cards, idempotencia de visitas
 * y emisión única de recompensa por ciclo.
 */
import { Injectable } from '@nestjs/common';
import {
  LoyaltyProgramStatus as PrismaProgramStatus,
  Prisma,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../../../audit/audit.service.js';
import { Errors } from '../../../../shared/common/app-error.js';
import { PrismaService } from '../../../../shared/database/prisma.service.js';
import { customerDisplayName } from '../../../customers/domain/display-name.js';
import type {
  LoyaltyCardLookupRecord,
  LoyaltyCardRecord,
  LoyaltyEnrollmentRecord,
  LoyaltyPassDesignRecord,
  LoyaltyProgramRecord,
  LoyaltyProgramStatus,
  LoyaltyRepositoryPort,
  LoyaltyRewardRecord,
  LoyaltyVisitRecord,
  PassDesignDraftInput,
  ProgramPublicationStats,
  RecordVisitResult,
  WalletPassSyncState,
} from '../../application/ports/loyalty.repository.port.js';
import type { TransactionClient } from '../../application/ports/unit-of-work.js';
import {
  normalizeStampIcon,
  parsePassDesignSnapshot,
  snapshotFromDraft,
  type PassDesignSnapshot,
} from '../../domain/pass-design.js';
import {
  applyRecordedVisit,
  recalculateProgressFromActiveVisits,
} from '../../domain/visit-progress.js';

type DbClient = Prisma.TransactionClient | PrismaService;

@Injectable()
export class PrismaLoyaltyRepository implements LoyaltyRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private client(tx?: TransactionClient): DbClient {
    return (tx as Prisma.TransactionClient | undefined) ?? this.prisma;
  }

  async listPrograms(
    businessId: string,
    query?: { status?: LoyaltyProgramStatus; search?: string },
  ): Promise<LoyaltyProgramRecord[]> {
    const where: Prisma.LoyaltyProgramWhereInput = { businessId };
    if (query?.status) {
      where.status = query.status;
    }
    if (query?.search?.trim()) {
      where.name = { contains: query.search.trim(), mode: 'insensitive' };
    }
    const rows = await this.prisma.loyaltyProgram.findMany({
      where,
      include: {
        passDesign: true,
        rewardDefinitions: { orderBy: { createdAt: 'asc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => this.mapProgram(row));
  }

  async findProgram(
    businessId: string,
    programId: string,
  ): Promise<LoyaltyProgramRecord | null> {
    const row = await this.prisma.loyaltyProgram.findFirst({
      where: { businessId, id: programId },
      include: {
        passDesign: true,
        rewardDefinitions: { orderBy: { createdAt: 'asc' }, take: 1 },
      },
    });
    return row ? this.mapProgram(row) : null;
  }

  async createProgram(input: {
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
  }): Promise<LoyaltyProgramRecord> {
    const programId = randomUUID();
    const definitionId = randomUUID();
    const designId = randomUUID();
    await this.prisma.$transaction(async (tx) => {
      await tx.loyaltyProgram.create({
        data: {
          id: programId,
          businessId: input.businessId,
          name: input.name,
          description: input.description,
          visitsRequired: input.visitsRequired,
          status: 'DRAFT',
          repeatable: input.repeatable,
          startsAt: input.startsAt,
          endsAt: input.endsAt,
          createdBy: input.actorId,
          updatedBy: input.actorId,
        },
      });
      await tx.loyaltyRewardDefinition.create({
        data: {
          id: definitionId,
          businessId: input.businessId,
          programId,
          title: input.rewardTitle,
          description: input.rewardDescription,
        },
      });
      // Colores iniciales de la marca del negocio; sin marca propia quedan los
      // defaults de la tabla (paleta de plataforma, igual que el resto de la app).
      const branding = await tx.businessBranding.findUnique({
        where: { businessId: input.businessId },
        select: { primaryColor: true, accentColor: true },
      });
      await tx.loyaltyProgramPassDesign.create({
        data: {
          id: designId,
          businessId: input.businessId,
          programId,
          ...(branding
            ? { backgroundColor: branding.primaryColor, stampColor: branding.accentColor }
            : {}),
        },
      });
      await this.audit.record(
        {
          businessId: input.businessId,
          actorUserId: input.actorId,
          action: 'LOYALTY_PROGRAM_CREATED',
          entityType: 'loyalty_program',
          entityId: programId,
          metadata: { name: input.name, visitsRequired: input.visitsRequired },
        },
        tx,
      );
    });
    const created = await this.findProgram(input.businessId, programId);
    if (!created) {
      throw Errors.loyaltyProgramNotFound();
    }
    return created;
  }

  async updateProgram(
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
  ): Promise<LoyaltyProgramRecord> {
    const current = await this.findProgram(businessId, programId);
    if (!current) {
      throw Errors.loyaltyProgramNotFound();
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.loyaltyProgram.update({
        where: { id: programId },
        data: {
          name: data.name,
          description: data.description,
          visitsRequired: data.visitsRequired,
          repeatable: data.repeatable,
          startsAt: data.startsAt,
          endsAt: data.endsAt,
          updatedBy: actorId,
        },
      });
      if (data.rewardTitle !== undefined || data.rewardDescription !== undefined) {
        const def = await tx.loyaltyRewardDefinition.findFirst({
          where: { businessId, programId },
          orderBy: { createdAt: 'asc' },
        });
        if (def) {
          await tx.loyaltyRewardDefinition.update({
            where: { id: def.id },
            data: {
              title: data.rewardTitle ?? def.title,
              description:
                data.rewardDescription !== undefined
                  ? data.rewardDescription
                  : def.description,
            },
          });
        }
      }
      await this.audit.record(
        {
          businessId,
          actorUserId: actorId,
          action: 'LOYALTY_PROGRAM_UPDATED',
          entityType: 'loyalty_program',
          entityId: programId,
        },
        tx,
      );
    });
    const updated = await this.findProgram(businessId, programId);
    if (!updated) {
      throw Errors.loyaltyProgramNotFound();
    }
    return updated;
  }

  async changeProgramStatus(
    businessId: string,
    programId: string,
    actorId: string,
    status: LoyaltyProgramStatus,
  ): Promise<LoyaltyProgramRecord> {
    const current = await this.findProgram(businessId, programId);
    if (!current) {
      throw Errors.loyaltyProgramNotFound();
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.loyaltyProgram.update({
        where: { id: programId },
        data: { status: status as PrismaProgramStatus, updatedBy: actorId },
      });
      await this.audit.record(
        {
          businessId,
          actorUserId: actorId,
          action: 'LOYALTY_PROGRAM_STATUS_CHANGED',
          entityType: 'loyalty_program',
          entityId: programId,
          metadata: { from: current.status, to: status },
        },
        tx,
      );
    });
    const updated = await this.findProgram(businessId, programId);
    if (!updated) {
      throw Errors.loyaltyProgramNotFound();
    }
    return updated;
  }

  async upsertPassDesign(
    businessId: string,
    programId: string,
    data: PassDesignDraftInput,
  ): Promise<LoyaltyPassDesignRecord> {
    const program = await this.findProgram(businessId, programId);
    if (!program) {
      throw Errors.loyaltyProgramNotFound();
    }
    const existing = await this.prisma.loyaltyProgramPassDesign.findFirst({
      where: { businessId, programId },
    });
    const row = existing
      ? await this.prisma.loyaltyProgramPassDesign.update({
          where: { id: existing.id },
          data: { ...data, revision: { increment: 1 } },
        })
      : await this.prisma.loyaltyProgramPassDesign.create({
          data: {
            id: randomUUID(),
            businessId,
            programId,
            ...data,
          },
        });
    return this.mapDesign(row);
  }

  async publishPassDesign(input: {
    businessId: string;
    programId: string;
    actorId: string;
    expectedRevision: number;
  }): Promise<{
    saved: LoyaltyPassDesignRecord;
    previousPublished: PassDesignSnapshot | null;
    affectedPasses: number;
  }> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM loyalty_program_pass_designs
        WHERE business_id = ${input.businessId}::uuid AND program_id = ${input.programId}::uuid
        FOR UPDATE
      `;
      const design = await tx.loyaltyProgramPassDesign.findFirst({
        where: { businessId: input.businessId, programId: input.programId },
      });
      if (!design) {
        throw Errors.loyaltyProgramNotFound();
      }
      if (design.revision !== input.expectedRevision) {
        throw Errors.loyaltyDesignRevisionConflict();
      }
      const draft = this.mapDesign(design);
      const snapshot = snapshotFromDraft(draft);
      const now = new Date();
      const row = await tx.loyaltyProgramPassDesign.update({
        where: { id: design.id },
        data: {
          publishedRevision: design.revision,
          publishedSnapshot: snapshot as unknown as Prisma.InputJsonValue,
          publishedAt: now,
        },
      });
      const passes = await tx.walletPass.updateMany({
        where: {
          businessId: input.businessId,
          revokedAt: null,
          card: { programId: input.programId, status: 'ACTIVE' },
        },
        data: { syncStatus: 'PENDING', syncError: null },
      });
      await this.audit.record(
        {
          businessId: input.businessId,
          actorUserId: input.actorId,
          action: 'LOYALTY_PASS_DESIGN_PUBLISHED',
          entityType: 'loyalty_program',
          entityId: input.programId,
          metadata: { revision: design.revision, affectedPasses: passes.count },
        },
        tx,
      );
      return {
        saved: this.mapDesign(row),
        previousPublished: draft.published,
        affectedPasses: passes.count,
      };
    });
  }

  async programPublicationStats(
    businessId: string,
    programId: string,
  ): Promise<ProgramPublicationStats> {
    const passWhere = {
      businessId,
      revokedAt: null,
      card: { programId, status: 'ACTIVE' as const },
    };
    const [activeEnrollments, activeCards, groups, errors] = await Promise.all([
      this.prisma.loyaltyEnrollment.count({ where: { businessId, programId, status: 'ACTIVE' } }),
      this.prisma.loyaltyCard.count({ where: { businessId, programId, status: 'ACTIVE' } }),
      this.prisma.walletPass.groupBy({
        by: ['provider', 'syncStatus'],
        where: passWhere,
        _count: { _all: true },
        _max: { lastSyncedAt: true },
      }),
      this.prisma.walletPass.findMany({
        where: { ...passWhere, syncStatus: 'FAILED' },
        select: { id: true, provider: true, syncError: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      }),
    ]);
    return {
      activeEnrollments,
      activeCards,
      passes: groups.map((g) => ({
        provider: g.provider,
        syncStatus: g.syncStatus,
        count: g._count._all,
        lastSyncedAt: g._max.lastSyncedAt,
      })),
      recentErrors: errors.map((e) => ({
        passId: e.id,
        provider: e.provider,
        syncError: e.syncError,
        updatedAt: e.updatedAt,
      })),
    };
  }

  async listPassesToSync(
    businessId: string,
    programId: string,
    statuses: WalletPassSyncState[],
    limit: number,
  ): Promise<Array<{ id: string }>> {
    return this.prisma.walletPass.findMany({
      where: {
        businessId,
        revokedAt: null,
        syncStatus: { in: statuses },
        card: { programId, status: 'ACTIVE' },
      },
      select: { id: true },
      orderBy: { updatedAt: 'asc' },
      take: limit,
    });
  }

  async setPassDesignStripUrl(
    businessId: string,
    programId: string,
    stripUrl: string | null,
  ): Promise<{ saved: LoyaltyPassDesignRecord; previousUrl: string | null }> {
    const program = await this.findProgram(businessId, programId);
    if (!program) {
      throw Errors.loyaltyProgramNotFound();
    }
    const existing = await this.prisma.loyaltyProgramPassDesign.findFirst({
      where: { businessId, programId },
    });
    const row = existing
      ? await this.prisma.loyaltyProgramPassDesign.update({
          where: { id: existing.id },
          data: { stripUrl, revision: { increment: 1 } },
        })
      : await this.prisma.loyaltyProgramPassDesign.create({
          data: { id: randomUUID(), businessId, programId, stripUrl },
        });
    return { saved: this.mapDesign(row), previousUrl: existing?.stripUrl ?? null };
  }

  async customerExists(businessId: string, customerId: string): Promise<boolean> {
    const row = await this.prisma.customer.findFirst({
      where: { businessId, id: customerId },
      select: { id: true },
    });
    return Boolean(row);
  }

  async enrollCustomer(input: {
    businessId: string;
    programId: string;
    customerId: string;
    actorId: string;
    source: string | null;
  }): Promise<LoyaltyEnrollmentRecord> {
    const program = await this.findProgram(input.businessId, input.programId);
    if (!program) {
      throw Errors.loyaltyProgramNotFound();
    }
    if (program.status !== 'ACTIVE') {
      throw Errors.loyaltyProgramNotActive();
    }
    if (!(await this.customerExists(input.businessId, input.customerId))) {
      throw Errors.loyaltyCustomerNotFound();
    }
    const existing = await this.prisma.loyaltyEnrollment.findFirst({
      where: {
        businessId: input.businessId,
        programId: input.programId,
        customerId: input.customerId,
      },
      include: { card: true },
    });
    if (existing) {
      throw Errors.loyaltyEnrollmentExists();
    }
    const enrollmentId = randomUUID();
    const cardId = randomUUID();
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.loyaltyEnrollment.create({
          data: {
            id: enrollmentId,
            businessId: input.businessId,
            programId: input.programId,
            customerId: input.customerId,
            enrolledByUserId: input.actorId,
            source: input.source,
            status: 'ACTIVE',
          },
        });
        await tx.loyaltyCard.create({
          data: {
            id: cardId,
            businessId: input.businessId,
            enrollmentId,
            programId: input.programId,
            customerId: input.customerId,
            status: 'ACTIVE',
            currentCycle: 1,
            visitsInCycle: 0,
            totalVisits: 0,
          },
        });
        await this.audit.record(
          {
            businessId: input.businessId,
            actorUserId: input.actorId,
            action: 'LOYALTY_ENROLLED',
            entityType: 'loyalty_enrollment',
            entityId: enrollmentId,
            metadata: {
              programId: input.programId,
              customerId: input.customerId,
              cardId,
            },
          },
          tx,
        );
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw Errors.loyaltyEnrollmentExists();
      }
      throw error;
    }
    return {
      id: enrollmentId,
      businessId: input.businessId,
      programId: input.programId,
      customerId: input.customerId,
      status: 'ACTIVE',
      enrolledAt: new Date(),
      enrolledByUserId: input.actorId,
      source: input.source,
      cardId,
    };
  }

  async listCustomerEnrollments(
    businessId: string,
    customerId: string,
  ): Promise<LoyaltyEnrollmentRecord[]> {
    const rows = await this.prisma.loyaltyEnrollment.findMany({
      where: { businessId, customerId },
      include: { card: true },
      orderBy: { enrolledAt: 'desc' },
    });
    return rows.map((row) => ({
      id: row.id,
      businessId: row.businessId,
      programId: row.programId,
      customerId: row.customerId,
      status: row.status,
      enrolledAt: row.enrolledAt,
      enrolledByUserId: row.enrolledByUserId,
      source: row.source,
      cardId: row.card!.id,
    }));
  }

  async findCard(
    businessId: string,
    cardId: string,
  ): Promise<LoyaltyCardRecord | null> {
    const row = await this.prisma.loyaltyCard.findFirst({
      where: { businessId, id: cardId },
    });
    if (!row) {
      return null;
    }
    const program = await this.prisma.loyaltyProgram.findFirst({
      where: { businessId, id: row.programId },
    });
    if (!program) {
      return null;
    }
    return this.mapCard(row, program);
  }

  async findCardsByCustomerDocument(
    businessId: string,
    normalizedDocument: string,
  ): Promise<LoyaltyCardLookupRecord[]> {
    // Los documentos se guardan tal como se escribieron (puntos, guiones…):
    // se compara la misma forma canónica que `normalizeCustomerDocument`.
    const matches = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM customers
      WHERE business_id = ${businessId}::uuid
        AND (
          upper(regexp_replace(coalesce(document_number, ''), '[^0-9A-Za-z]', '', 'g')) = ${normalizedDocument}
          OR upper(regexp_replace(coalesce(nit, ''), '[^0-9A-Za-z]', '', 'g')) = ${normalizedDocument}
        )
      ORDER BY created_at ASC
      LIMIT 10`;
    if (!matches.length) {
      return [];
    }
    const customers = await this.prisma.customer.findMany({
      where: { businessId, id: { in: matches.map((m) => m.id) } },
      orderBy: { createdAt: 'asc' },
      include: {
        loyaltyEnrollments: {
          where: { card: { status: 'ACTIVE' } },
          orderBy: { enrolledAt: 'asc' },
          include: { card: true, program: true },
        },
      },
    });
    return customers.map((customer) => ({
      customer: {
        id: customer.id,
        type: customer.type,
        displayName: customerDisplayName(customer),
        documentType: customer.documentType,
        documentNumber: customer.documentNumber,
        nit: customer.nit,
      },
      cards: customer.loyaltyEnrollments
        .filter((enrollment) => enrollment.card)
        .map((enrollment) => this.mapCard(enrollment.card!, enrollment.program)),
    }));
  }

  async listVisits(
    businessId: string,
    cardId: string,
    page: number,
    pageSize: number,
  ): Promise<{ items: LoyaltyVisitRecord[]; total: number }> {
    const where = { businessId, cardId };
    const [total, rows] = await Promise.all([
      this.prisma.loyaltyVisit.count({ where }),
      this.prisma.loyaltyVisit.findMany({
        where,
        orderBy: { occurredAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items: rows.map((r) => this.mapVisit(r)), total };
  }

  async listRewards(
    businessId: string,
    cardId: string,
  ): Promise<LoyaltyRewardRecord[]> {
    const rows = await this.prisma.loyaltyReward.findMany({
      where: { businessId, cardId },
      include: { rewardDefinition: true },
      orderBy: { issuedAt: 'desc' },
    });
    return rows.map((r) => this.mapReward(r));
  }

  async recordVisit(
    input: {
      businessId: string;
      cardId: string;
      actorId: string;
      idempotencyKey: string;
      source: string | null;
      occurredAt: Date;
    },
    tx?: TransactionClient,
  ): Promise<RecordVisitResult> {
    const db = this.client(tx);
    const existing = await db.loyaltyVisit.findFirst({
      where: { businessId: input.businessId, idempotencyKey: input.idempotencyKey },
    });
    if (existing) {
      if (existing.cardId !== input.cardId) {
        throw Errors.loyaltyVisitIdempotencyConflict();
      }
      const card = await this.findCard(input.businessId, input.cardId);
      if (!card) {
        throw Errors.loyaltyCardNotFound();
      }
      return {
        visit: this.mapVisit(existing),
        card,
        reward: null,
        replayed: true,
      };
    }

    await db.$queryRaw`
      SELECT id FROM loyalty_cards
      WHERE business_id = ${input.businessId}::uuid AND id = ${input.cardId}::uuid
      FOR UPDATE
    `;

    const cardRow = await db.loyaltyCard.findFirst({
      where: { businessId: input.businessId, id: input.cardId },
    });
    if (!cardRow) {
      throw Errors.loyaltyCardNotFound();
    }
    const program = await db.loyaltyProgram.findFirst({
      where: { businessId: input.businessId, id: cardRow.programId },
    });
    if (!program) {
      throw Errors.loyaltyProgramNotFound();
    }
    if (program.status !== 'ACTIVE') {
      throw Errors.loyaltyProgramNotActive();
    }

    const progress = applyRecordedVisit({
      currentCycle: cardRow.currentCycle,
      visitsInCycle: cardRow.visitsInCycle,
      totalVisits: cardRow.totalVisits,
      visitsRequired: program.visitsRequired,
      repeatable: program.repeatable,
    });

    // visitNumber único por ciclo aunque existan filas VOIDED (no reutilizar huecos).
    const maxVisit = await db.loyaltyVisit.aggregate({
      where: {
        businessId: input.businessId,
        cardId: input.cardId,
        cycle: progress.cycle,
      },
      _max: { visitNumber: true },
    });
    const visitNumber = (maxVisit._max.visitNumber ?? 0) + 1;

    const visitId = randomUUID();
    const visit = await db.loyaltyVisit.create({
      data: {
        id: visitId,
        businessId: input.businessId,
        cardId: input.cardId,
        cycle: progress.cycle,
        visitNumber,
        status: 'ACTIVE',
        occurredAt: input.occurredAt,
        recordedByUserId: input.actorId,
        source: input.source,
        idempotencyKey: input.idempotencyKey,
      },
    });

    await db.loyaltyCard.update({
      where: { id: input.cardId },
      data: {
        currentCycle: progress.nextState.currentCycle,
        visitsInCycle: progress.nextState.visitsInCycle,
        totalVisits: progress.nextState.totalVisits,
        lastVisitAt: input.occurredAt,
      },
    });

    let reward: LoyaltyRewardRecord | null = null;
    if (progress.issuedRewardCycle != null) {
      const definition = await db.loyaltyRewardDefinition.findFirst({
        where: { businessId: input.businessId, programId: program.id },
        orderBy: { createdAt: 'asc' },
      });
      if (!definition) {
        throw Errors.loyaltyInvalid('El programa no tiene definición de recompensa.');
      }
      const existingReward = await db.loyaltyReward.findFirst({
        where: {
          businessId: input.businessId,
          cardId: input.cardId,
          cycle: progress.issuedRewardCycle,
        },
        include: { rewardDefinition: true },
      });
      if (existingReward?.status === 'REDEEMED') {
        throw Errors.loyaltyRewardAlreadyRedeemed();
      }
      let rewardId = existingReward?.id;
      let created;
      if (existingReward && existingReward.status === 'CANCELLED') {
        created = await db.loyaltyReward.update({
          where: { id: existingReward.id },
          data: {
            status: 'AVAILABLE',
            issuedAt: new Date(),
            redeemedAt: null,
            redeemedByUserId: null,
            redeemNotes: null,
          },
          include: { rewardDefinition: true },
        });
        rewardId = created.id;
      } else if (!existingReward) {
        rewardId = randomUUID();
        created = await db.loyaltyReward.create({
          data: {
            id: rewardId,
            businessId: input.businessId,
            cardId: input.cardId,
            rewardDefinitionId: definition.id,
            cycle: progress.issuedRewardCycle,
            status: 'AVAILABLE',
          },
          include: { rewardDefinition: true },
        });
      } else {
        created = existingReward;
        rewardId = existingReward.id;
      }
      reward = this.mapReward(created);
      await this.audit.record(
        {
          businessId: input.businessId,
          actorUserId: input.actorId,
          action: 'LOYALTY_REWARD_ISSUED',
          entityType: 'loyalty_reward',
          entityId: rewardId!,
          metadata: { cardId: input.cardId, cycle: progress.issuedRewardCycle },
        },
        db as Prisma.TransactionClient,
      );
    }

    await this.audit.record(
      {
        businessId: input.businessId,
        actorUserId: input.actorId,
        action: 'LOYALTY_VISIT_RECORDED',
        entityType: 'loyalty_visit',
        entityId: visitId,
        metadata: {
          cardId: input.cardId,
          cycle: progress.cycle,
          visitNumber,
        },
      },
      db as Prisma.TransactionClient,
    );

    const card = this.mapCard(
      {
        ...cardRow,
        currentCycle: progress.nextState.currentCycle,
        visitsInCycle: progress.nextState.visitsInCycle,
        totalVisits: progress.nextState.totalVisits,
        lastVisitAt: input.occurredAt,
      },
      program,
    );

    return {
      visit: this.mapVisit(visit),
      card,
      reward,
      replayed: false,
    };
  }

  async voidVisit(
    input: {
      businessId: string;
      visitId: string;
      actorId: string;
      reason: string;
    },
    tx?: TransactionClient,
  ): Promise<{ visit: LoyaltyVisitRecord; card: LoyaltyCardRecord }> {
    const db = this.client(tx);
    const visit = await db.loyaltyVisit.findFirst({
      where: { businessId: input.businessId, id: input.visitId },
    });
    if (!visit) {
      throw Errors.loyaltyVisitNotFound();
    }
    if (visit.status === 'VOIDED') {
      throw Errors.loyaltyVisitAlreadyVoided();
    }

    await db.$queryRaw`
      SELECT id FROM loyalty_cards
      WHERE business_id = ${input.businessId}::uuid AND id = ${visit.cardId}::uuid
      FOR UPDATE
    `;

    const redeemed = await db.loyaltyReward.findFirst({
      where: {
        businessId: input.businessId,
        cardId: visit.cardId,
        cycle: visit.cycle,
        status: 'REDEEMED',
      },
    });
    if (redeemed) {
      throw Errors.loyaltyRewardAlreadyRedeemed();
    }

    const rewardForCycle = await db.loyaltyReward.findFirst({
      where: {
        businessId: input.businessId,
        cardId: visit.cardId,
        cycle: visit.cycle,
        status: 'AVAILABLE',
      },
    });
    if (rewardForCycle) {
      await db.loyaltyReward.update({
        where: { id: rewardForCycle.id },
        data: { status: 'CANCELLED' },
      });
    }

    const voided = await db.loyaltyVisit.update({
      where: { id: visit.id },
      data: {
        status: 'VOIDED',
        voidedAt: new Date(),
        voidedByUserId: input.actorId,
        voidReason: input.reason,
      },
    });

    const activeCount = await db.loyaltyVisit.count({
      where: { businessId: input.businessId, cardId: visit.cardId, status: 'ACTIVE' },
    });
    const cardRow = await db.loyaltyCard.findFirst({
      where: { businessId: input.businessId, id: visit.cardId },
    });
    if (!cardRow) {
      throw Errors.loyaltyCardNotFound();
    }
    const program = await db.loyaltyProgram.findFirst({
      where: { businessId: input.businessId, id: cardRow.programId },
    });
    if (!program) {
      throw Errors.loyaltyProgramNotFound();
    }
    const next = recalculateProgressFromActiveVisits({
      visitsRequired: program.visitsRequired,
      repeatable: program.repeatable,
      activeVisitCount: activeCount,
    });
    const lastActive = await db.loyaltyVisit.findFirst({
      where: { businessId: input.businessId, cardId: visit.cardId, status: 'ACTIVE' },
      orderBy: { occurredAt: 'desc' },
    });
    await db.loyaltyCard.update({
      where: { id: visit.cardId },
      data: {
        currentCycle: next.currentCycle,
        visitsInCycle: next.visitsInCycle,
        totalVisits: next.totalVisits,
        lastVisitAt: lastActive?.occurredAt ?? null,
      },
    });

    await this.audit.record(
      {
        businessId: input.businessId,
        actorUserId: input.actorId,
        action: 'LOYALTY_VISIT_VOIDED',
        entityType: 'loyalty_visit',
        entityId: visit.id,
        metadata: { reason: input.reason, cardId: visit.cardId },
      },
      db as Prisma.TransactionClient,
    );

    return {
      visit: this.mapVisit(voided),
      card: this.mapCard(
        {
          ...cardRow,
          currentCycle: next.currentCycle,
          visitsInCycle: next.visitsInCycle,
          totalVisits: next.totalVisits,
          lastVisitAt: lastActive?.occurredAt ?? null,
        },
        program,
      ),
    };
  }

  async redeemReward(
    input: {
      businessId: string;
      rewardId: string;
      actorId: string;
      notes: string | null;
    },
    tx?: TransactionClient,
  ): Promise<LoyaltyRewardRecord> {
    const db = this.client(tx);
    const reward = await db.loyaltyReward.findFirst({
      where: { businessId: input.businessId, id: input.rewardId },
      include: { rewardDefinition: true },
    });
    if (!reward) {
      throw Errors.loyaltyRewardNotFound();
    }
    if (reward.status === 'REDEEMED') {
      throw Errors.loyaltyRewardAlreadyRedeemed();
    }
    if (reward.status !== 'AVAILABLE') {
      throw Errors.loyaltyRewardNotAvailable();
    }
    const updated = await db.loyaltyReward.update({
      where: { id: reward.id },
      data: {
        status: 'REDEEMED',
        redeemedAt: new Date(),
        redeemedByUserId: input.actorId,
        redeemNotes: input.notes,
      },
      include: { rewardDefinition: true },
    });
    await this.audit.record(
      {
        businessId: input.businessId,
        actorUserId: input.actorId,
        action: 'LOYALTY_REWARD_REDEEMED',
        entityType: 'loyalty_reward',
        entityId: reward.id,
      },
      db as Prisma.TransactionClient,
    );
    return this.mapReward(updated);
  }

  private mapProgram(
    row: Prisma.LoyaltyProgramGetPayload<{
      include: {
        passDesign: true;
        rewardDefinitions: true;
      };
    }>,
  ): LoyaltyProgramRecord {
    const def = row.rewardDefinitions[0] ?? null;
    return {
      id: row.id,
      businessId: row.businessId,
      name: row.name,
      description: row.description,
      visitsRequired: row.visitsRequired,
      status: row.status,
      repeatable: row.repeatable,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      rewardTitle: def?.title ?? null,
      rewardDescription: def?.description ?? null,
      passDesign: row.passDesign ? this.mapDesign(row.passDesign) : null,
    };
  }

  private mapDesign(
    row: Prisma.LoyaltyProgramPassDesignGetPayload<object>,
  ): LoyaltyPassDesignRecord {
    return {
      id: row.id,
      programId: row.programId,
      backgroundColor: row.backgroundColor,
      foregroundColor: row.foregroundColor,
      labelColor: row.labelColor,
      stampColor: row.stampColor,
      stampPendingColor: row.stampPendingColor,
      stampIcon: normalizeStampIcon(row.stampIcon),
      logoUrl: row.logoUrl,
      stripUrl: row.stripUrl,
      headerText: row.headerText,
      secondaryText: row.secondaryText,
      organizationName: row.organizationName,
      rewardDescriptionTemplate: row.rewardDescriptionTemplate,
      revision: row.revision,
      publishedRevision: row.publishedRevision,
      publishedAt: row.publishedAt,
      published: parsePassDesignSnapshot(row.publishedSnapshot),
      updatedAt: row.updatedAt,
    };
  }

  private mapCard(
    row: {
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
    },
    program: {
      name: string;
      status: LoyaltyProgramStatus;
      visitsRequired: number;
      repeatable: boolean;
    },
  ): LoyaltyCardRecord {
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
      lastVisitAt: row.lastVisitAt,
      visitsRequired: program.visitsRequired,
      programName: program.name,
      programStatus: program.status,
      repeatable: program.repeatable,
    };
  }

  private mapVisit(row: {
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
  }): LoyaltyVisitRecord {
    return { ...row };
  }

  private mapReward(
    row: {
      id: string;
      businessId: string;
      cardId: string;
      cycle: number;
      status: string;
      issuedAt: Date;
      redeemedAt: Date | null;
      redeemedByUserId: string | null;
      redeemNotes: string | null;
      rewardDefinition: { title: string; description: string | null };
    },
  ): LoyaltyRewardRecord {
    return {
      id: row.id,
      businessId: row.businessId,
      cardId: row.cardId,
      cycle: row.cycle,
      status: row.status,
      title: row.rewardDefinition.title,
      description: row.rewardDefinition.description,
      issuedAt: row.issuedAt,
      redeemedAt: row.redeemedAt,
      redeemedByUserId: row.redeemedByUserId,
      redeemNotes: row.redeemNotes,
    };
  }
}
