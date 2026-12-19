/**
 * Publicación del diseño de tarjeta en Wallet: estado, publicar y sincronizar.
 *
 * Publicar copia el borrador a la versión publicada y marca los pases del
 * programa como PENDING en una sola transacción; luego sincroniza dentro de
 * un presupuesto de tiempo. No se agenda trabajo en segundo plano porque en
 * serverless se corta al responder: lo que no alcanza queda PENDING y el
 * cliente continúa con `SyncProgramWalletPassesUseCase` hasta vaciarlo.
 *
 * Google se actualiza al instante (PATCH de clase/objeto). En Apple el pase
 * se regenera al descargarlo, pero el aviso push (APNs) sigue pendiente: los
 * iPhone lo ven al refrescar el pase manualmente.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { hasUnpublishedChanges } from '../domain/pass-design.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type {
  LoyaltyRepositoryPort,
  ProgramPublicationStats,
  WalletPassSyncState,
} from './ports/loyalty.repository.port.js';
import { StampBackgroundFiles } from './stamp-background-files.js';
import { SyncWalletPassUseCase } from './sync-wallet-pass.use-case.js';

/** Margen para responder antes del timeout de la función serverless. */
export const PUBLICATION_SYNC_BUDGET_MS = 8_000;
const SYNC_BATCH = 25;

export type WalletProvider = 'APPLE' | 'GOOGLE';

export interface ProviderPublicationSummary {
  provider: WalletProvider;
  total: number;
  synced: number;
  pending: number;
  failed: number;
  lastSyncedAt: Date | null;
}

export interface ProgramPublicationView {
  revision: number;
  publishedRevision: number | null;
  publishedAt: Date | null;
  hasUnpublishedChanges: boolean;
  activeEnrollments: number;
  activeCards: number;
  providers: ProviderPublicationSummary[];
  recentErrors: ProgramPublicationStats['recentErrors'];
}

export interface SyncRunResult {
  processed: number;
  synced: number;
  failed: number;
  /** Pases que siguen PENDING (no incluye FAILED: esos se reintentan a mano). */
  remaining: number;
}

export function summarizeProviders(
  passes: ProgramPublicationStats['passes'],
): ProviderPublicationSummary[] {
  return (['GOOGLE', 'APPLE'] as const).map((provider) => {
    const rows = passes.filter((p) => p.provider === provider);
    const count = (status: WalletPassSyncState) =>
      rows.filter((r) => r.syncStatus === status).reduce((sum, r) => sum + r.count, 0);
    const lastSyncedAt = rows
      .map((r) => r.lastSyncedAt)
      .filter((d): d is Date => d instanceof Date)
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    const synced = count('SYNCED');
    const pending = count('PENDING');
    const failed = count('FAILED');
    return { provider, total: synced + pending + failed, synced, pending, failed, lastSyncedAt };
  });
}

@Injectable()
export class GetLoyaltyProgramPublicationUseCase {
  constructor(@Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort) {}

  async execute(input: { businessId: string; programId: string }): Promise<ProgramPublicationView> {
    const program = await this.repo.findProgram(input.businessId, input.programId);
    if (!program?.passDesign) {
      throw Errors.loyaltyProgramNotFound();
    }
    const design = program.passDesign;
    const stats = await this.repo.programPublicationStats(input.businessId, input.programId);
    return {
      revision: design.revision,
      publishedRevision: design.publishedRevision,
      publishedAt: design.publishedAt,
      hasUnpublishedChanges: hasUnpublishedChanges(design.revision, design.publishedRevision),
      activeEnrollments: stats.activeEnrollments,
      activeCards: stats.activeCards,
      providers: summarizeProviders(stats.passes),
      recentErrors: stats.recentErrors,
    };
  }
}

@Injectable()
export class SyncProgramWalletPassesUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
    private readonly walletSync: SyncWalletPassUseCase,
  ) {}

  async execute(input: {
    businessId: string;
    programId: string;
    includeFailed?: boolean;
    budgetMs?: number;
  }): Promise<SyncRunResult> {
    const program = await this.repo.findProgram(input.businessId, input.programId);
    if (!program) {
      throw Errors.loyaltyProgramNotFound();
    }
    const deadline = Date.now() + (input.budgetMs ?? PUBLICATION_SYNC_BUDGET_MS);
    const result: SyncRunResult = { processed: 0, synced: 0, failed: 0, remaining: 0 };
    // Los FAILED se reintentan una sola vez por llamada para no girar en bucle.
    const statuses: WalletPassSyncState[] = input.includeFailed ? ['PENDING', 'FAILED'] : ['PENDING'];
    const attempted = new Set<string>();

    while (Date.now() < deadline) {
      const batch = (
        await this.repo.listPassesToSync(
          input.businessId,
          input.programId,
          statuses,
          SYNC_BATCH + attempted.size,
        )
      ).filter((p) => !attempted.has(p.id));
      if (batch.length === 0) {
        break;
      }
      for (const pass of batch.slice(0, SYNC_BATCH)) {
        if (Date.now() >= deadline) {
          break;
        }
        attempted.add(pass.id);
        const synced = await this.walletSync.execute({
          businessId: input.businessId,
          passId: pass.id,
        });
        result.processed += 1;
        if (synced.syncStatus === 'SYNCED') {
          result.synced += 1;
        } else {
          result.failed += 1;
        }
      }
    }

    const stats = await this.repo.programPublicationStats(input.businessId, input.programId);
    result.remaining = stats.passes
      .filter((p) => p.syncStatus === 'PENDING')
      .reduce((sum, p) => sum + p.count, 0);
    return result;
  }
}

@Injectable()
export class PublishLoyaltyPassDesignUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
    private readonly files: StampBackgroundFiles,
    private readonly syncPasses: SyncProgramWalletPassesUseCase,
  ) {}

  async execute(input: {
    businessId: string;
    programId: string;
    actorId: string;
    revision: number;
  }): Promise<{ affectedPasses: number; sync: SyncRunResult }> {
    const published = await this.repo.publishPassDesign({
      businessId: input.businessId,
      programId: input.programId,
      actorId: input.actorId,
      expectedRevision: input.revision,
    });
    await this.files.discardUnlessPublished(
      published.previousPublished?.stripUrl,
      published.saved,
    );
    const sync =
      published.affectedPasses > 0
        ? await this.syncPasses.execute({
            businessId: input.businessId,
            programId: input.programId,
          })
        : { processed: 0, synced: 0, failed: 0, remaining: 0 };
    return { affectedPasses: published.affectedPasses, sync };
  }
}
