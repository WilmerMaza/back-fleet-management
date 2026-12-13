/**
 * Crea un programa de fidelización en estado DRAFT con diseño y recompensa por defecto.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { LOYALTY_REPOSITORY } from '../loyalty.tokens.js';
import type { LoyaltyRepositoryPort } from './ports/loyalty.repository.port.js';

@Injectable()
export class CreateLoyaltyProgramUseCase {
  constructor(
    @Inject(LOYALTY_REPOSITORY) private readonly repo: LoyaltyRepositoryPort,
  ) {}

  async execute(input: {
    businessId: string;
    actorId: string;
    name: string;
    description?: string;
    visitsRequired: number;
    repeatable?: boolean;
    startsAt?: string;
    endsAt?: string;
    rewardTitle: string;
    rewardDescription?: string;
  }) {
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (!name || name.length > 120) {
      throw Errors.loyaltyInvalid('El nombre del programa es obligatorio (máx. 120).');
    }
    if (!Number.isInteger(input.visitsRequired) || input.visitsRequired < 1) {
      throw Errors.loyaltyInvalid('visitsRequired debe ser un entero ≥ 1.');
    }
    const rewardTitle = input.rewardTitle.trim().replace(/\s+/g, ' ');
    if (!rewardTitle) {
      throw Errors.loyaltyInvalid('El título de la recompensa es obligatorio.');
    }
    return this.repo.createProgram({
      businessId: input.businessId,
      actorId: input.actorId,
      name,
      description: optionalText(input.description, 500),
      visitsRequired: input.visitsRequired,
      repeatable: input.repeatable ?? true,
      startsAt: parseDate(input.startsAt),
      endsAt: parseDate(input.endsAt),
      rewardTitle,
      rewardDescription: optionalText(input.rewardDescription, 500),
    });
  }
}

function optionalText(value: string | undefined, max: number): string | null {
  if (value == null) return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw Errors.loyaltyInvalid('Fecha inválida.');
  }
  return d;
}
