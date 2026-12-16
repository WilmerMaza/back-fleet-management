/**
 * Actualiza el diseño visual del pase asociado al programa.
 *
 * Tras guardar, refresca los pases Wallet del programa en segundo plano
 * para que colores e icono lleguen al hero sin bloquear la respuesta.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { AppLogger } from '../../../shared/logging/app-logger.js';
import { PrismaService } from '../../../shared/database/prisma.service.js';
import { isValidHexColor } from '../domain/visit-progress.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';
import { SyncWalletPassUseCase } from './sync-wallet-pass.use-case.js';

@Injectable()
export class UpsertLoyaltyPassDesignUseCase {
  private readonly logger = new AppLogger();

  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
    private readonly prisma: PrismaService,
    private readonly walletSync: SyncWalletPassUseCase,
  ) {}

  async execute(input: {
    businessId: string;
    programId: string;
    backgroundColor: string;
    foregroundColor: string;
    labelColor: string;
    stampIcon?: 'check' | 'oil_drop';
    logoUrl?: string | null;
    stripUrl?: string | null;
    headerText?: string | null;
    secondaryText?: string | null;
    organizationName?: string | null;
    rewardDescriptionTemplate?: string | null;
  }) {
    for (const [label, color] of [
      ['backgroundColor', input.backgroundColor],
      ['foregroundColor', input.foregroundColor],
      ['labelColor', input.labelColor],
    ] as const) {
      if (!isValidHexColor(color)) {
        throw Errors.loyaltyInvalid(`${label} debe ser un color hex válido.`);
      }
    }
    const saved = await this.repo.upsertPassDesign(input.businessId, input.programId, {
      backgroundColor: input.backgroundColor.trim(),
      foregroundColor: input.foregroundColor.trim(),
      labelColor: input.labelColor.trim(),
      stampIcon: input.stampIcon === 'oil_drop' ? 'oil_drop' : 'check',
      logoUrl: emptyToNull(input.logoUrl, 500),
      stripUrl: emptyToNull(input.stripUrl, 500),
      headerText: emptyToNull(input.headerText, 60),
      secondaryText: emptyToNull(input.secondaryText, 120),
      organizationName: emptyToNull(input.organizationName, 60),
      rewardDescriptionTemplate: emptyToNull(input.rewardDescriptionTemplate, 180),
    });
    void this.refreshWalletPasses(input.businessId, input.programId);
    return saved;
  }

  private async refreshWalletPasses(businessId: string, programId: string): Promise<void> {
    try {
      const cards = await this.prisma.loyaltyCard.findMany({
        where: { businessId, programId, status: 'ACTIVE' },
        select: { id: true },
        take: 40,
      });
      for (const card of cards) {
        await this.walletSync.syncAllForCard(businessId, card.id);
      }
    } catch (err) {
      this.logger.warn('loyalty_design_wallet_refresh_failed', {
        programId,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

function emptyToNull(
  value: string | null | undefined,
  max: number,
): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}
