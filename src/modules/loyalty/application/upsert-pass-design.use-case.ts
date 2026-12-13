/** Actualiza el diseño visual del pase asociado al programa. */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { isValidHexColor } from '../domain/visit-progress.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';

@Injectable()
export class UpsertLoyaltyPassDesignUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  execute(input: {
    businessId: string;
    programId: string;
    backgroundColor: string;
    foregroundColor: string;
    labelColor: string;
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
    return this.repo.upsertPassDesign(input.businessId, input.programId, {
      backgroundColor: input.backgroundColor.trim(),
      foregroundColor: input.foregroundColor.trim(),
      labelColor: input.labelColor.trim(),
      logoUrl: emptyToNull(input.logoUrl, 500),
      stripUrl: emptyToNull(input.stripUrl, 500),
      headerText: emptyToNull(input.headerText, 60),
      secondaryText: emptyToNull(input.secondaryText, 120),
      organizationName: emptyToNull(input.organizationName, 60),
      rewardDescriptionTemplate: emptyToNull(input.rewardDescriptionTemplate, 180),
    });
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
