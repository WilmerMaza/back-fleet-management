/**
 * Guarda el borrador del diseño visual de la tarjeta.
 *
 * No toca las tarjetas emitidas: Wallet lee la versión publicada y solo
 * `PublishLoyaltyPassDesignUseCase` la cambia. La foto de fondo tampoco se
 * toca aquí: tiene su propio endpoint de subida.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { normalizeStampIcon } from '../domain/pass-design.js';
import { isValidHexColor } from '../domain/visit-progress.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';

export interface UpsertPassDesignInput {
  businessId: string;
  programId: string;
  backgroundColor: string;
  /** Texto (valores) del pase. */
  foregroundColor: string;
  /** Etiquetas del pase; por defecto igual al texto. */
  labelColor?: string | null;
  stampColor?: string | null;
  stampPendingColor?: string | null;
  stampIcon?: string;
  logoUrl?: string | null;
  headerText?: string | null;
  secondaryText?: string | null;
  organizationName?: string | null;
  rewardDescriptionTemplate?: string | null;
}

@Injectable()
export class UpsertLoyaltyPassDesignUseCase {
  constructor(@Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort) {}

  async execute(input: UpsertPassDesignInput) {
    const backgroundColor = requiredHex('backgroundColor', input.backgroundColor);
    const foregroundColor = requiredHex('foregroundColor', input.foregroundColor);
    return this.repo.upsertPassDesign(input.businessId, input.programId, {
      backgroundColor,
      foregroundColor,
      labelColor: optionalHex('labelColor', input.labelColor) ?? foregroundColor,
      stampColor: optionalHex('stampColor', input.stampColor),
      stampPendingColor: optionalHex('stampPendingColor', input.stampPendingColor),
      stampIcon: normalizeStampIcon(input.stampIcon),
      logoUrl: emptyToNull(input.logoUrl, 500),
      headerText: emptyToNull(input.headerText, 60),
      secondaryText: emptyToNull(input.secondaryText, 120),
      organizationName: emptyToNull(input.organizationName, 60),
      rewardDescriptionTemplate: emptyToNull(input.rewardDescriptionTemplate, 180),
    });
  }
}

function requiredHex(label: string, value: string): string {
  const trimmed = (value ?? '').trim().toUpperCase();
  if (!isValidHexColor(trimmed)) {
    throw Errors.loyaltyInvalid(`${label} debe ser un color hex válido.`);
  }
  return trimmed;
}

function optionalHex(label: string, value: string | null | undefined): string | null {
  if (value == null || !value.trim()) {
    return null;
  }
  return requiredHex(label, value);
}

function emptyToNull(value: string | null | undefined, max: number): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}
