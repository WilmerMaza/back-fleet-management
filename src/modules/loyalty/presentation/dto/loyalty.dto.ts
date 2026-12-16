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

export class PassDesignDto {
  @IsString()
  @MaxLength(9)
  backgroundColor!: string;

  @IsString()
  @MaxLength(9)
  foregroundColor!: string;

  @IsString()
  @MaxLength(9)
  labelColor!: string;

  @IsOptional()
  @IsIn(['check', 'oil_drop'])
  stampIcon?: 'check' | 'oil_drop';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  logoUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  stripUrl?: string | null;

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
