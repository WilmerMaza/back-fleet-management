/**
 * Actualiza el diseño visual del pase asociado al programa.
 *
 * Tras guardar, refresca los pases Wallet del programa en segundo plano
 * para que colores e icono lleguen al hero sin bloquear la respuesta.
 * La foto de fondo no se toca aquí: tiene su propio endpoint de subida.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { isValidHexColor } from '../domain/visit-progress.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';
import { RefreshProgramWalletPasses } from './refresh-program-wallet-passes.js';

@Injectable()
export class UpsertLoyaltyPassDesignUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
    private readonly walletRefresh: RefreshProgramWalletPasses,
  ) {}

  async execute(input: {
    businessId: string;
    programId: string;
    backgroundColor: string;
    foregroundColor: string;
    labelColor: string;
    stampIcon?: 'check' | 'oil_drop';
    logoUrl?: string | null;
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
      headerText: emptyToNull(input.headerText, 60),
      secondaryText: emptyToNull(input.secondaryText, 120),
      organizationName: emptyToNull(input.organizationName, 60),
      rewardDescriptionTemplate: emptyToNull(input.rewardDescriptionTemplate, 180),
    });
    this.walletRefresh.schedule(input.businessId, input.programId);
    return saved;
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
