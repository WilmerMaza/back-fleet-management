/**
 * DTOs HTTP del módulo de fidelización.
 */
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CARD_SCAN_CODE_MAX_LENGTH } from '../../domain/card-scan-code.js';
import { STAMP_ICONS } from '../../domain/pass-design.js';

export class ListProgramsQueryDto {
  @IsOptional()
  @IsIn(['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED'])
  status?: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class CreateProgramDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  visitsRequired!: number;

  @IsOptional()
  @IsBoolean()
  repeatable?: boolean;

  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @IsOptional()
  @IsISO8601()
  endsAt?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(180)
  rewardTitle!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  rewardDescription?: string;
}

export class UpdateProgramDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  visitsRequired?: number;

  @IsOptional()
  @IsBoolean()
  repeatable?: boolean;

  @IsOptional()
  @IsISO8601()
  startsAt?: string | null;

  @IsOptional()
  @IsISO8601()
  endsAt?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  rewardTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  rewardDescription?: string | null;
}

export class ChangeProgramStatusDto {
  @IsIn(['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED'])
  status!: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
}

/** `check` / `oil_drop`: clientes anteriores; se guardan como `circle` / `drop`. */
const STAMP_ICON_INPUTS = [...STAMP_ICONS, 'check', 'oil_drop'];

export class PassDesignDto {
  @IsString()
  @MaxLength(9)
  backgroundColor!: string;

  /** Color del texto (valores) del pase. */
  @IsString()
  @MaxLength(9)
  foregroundColor!: string;

  /** Color de las etiquetas; por defecto igual al texto. */
  @IsOptional()
  @IsString()
  @MaxLength(9)
  labelColor?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(9)
  stampColor?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(9)
  stampPendingColor?: string | null;

  @IsOptional()
  @IsIn(STAMP_ICON_INPUTS)
  stampIcon?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  logoUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  headerText?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  secondaryText?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  organizationName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  rewardDescriptionTemplate?: string | null;
}

export class PassDesignPreviewDto extends PassDesignDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  visitsInCycle!: number;

  /** Visitas del formulario de reglas aún sin guardar; si falta, las del programa. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  visitsRequired?: number;

  @IsIn(['googleHero', 'appleStrip'])
  canvas!: 'googleHero' | 'appleStrip';

  /** Hay foto en el borrador: el SVG sale con velo para ponerla debajo. */
  @IsOptional()
  @IsBoolean()
  withBackground?: boolean;
}

export class PublishPassDesignDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  revision!: number;
}

export class SyncProgramPassesDto {
  @IsOptional()
  @IsBoolean()
  includeFailed?: boolean;
}

export class EnrollCustomerDto {
  @IsUUID()
  customerId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  source?: string;
}

export class RecordVisitDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  idempotencyKey!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  source?: string;

  @IsOptional()
  @IsISO8601()
  occurredAt?: string;
}

export class VoidVisitDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}

export class RedeemRewardDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class LookupCardsQueryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(CARD_SCAN_CODE_MAX_LENGTH)
  document!: string;
}

export class ListVisitsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
