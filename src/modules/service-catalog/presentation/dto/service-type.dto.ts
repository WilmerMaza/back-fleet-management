/**
 * DTOs HTTP del catálogo de tipos de servicio (contrato 05).
 */
import { EntityStatus } from '@prisma/client';
import {
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

const MONEY = /^\d+(\.\d{1,2})?$/;

export class CreateServiceTypeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  code!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(180)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;

  @IsOptional()
  @ValidateIf((_, value) => value != null && value !== '')
  @Matches(MONEY)
  salePrice?: string | null;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, unknown>;
}

export class UpdateServiceTypeDto {
  @IsOptional()
  @IsString()
  @MaxLength(180)
  name?: string;

  @IsOptional()
  @ValidateIf((_, value) => value != null)
  @IsString()
  @MaxLength(80)
  category?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value != null)
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;

  @IsOptional()
  @ValidateIf((_, value) => value != null && value !== '')
  @Matches(MONEY)
  salePrice?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value != null)
  @IsObject()
  parameters?: Record<string, unknown> | null;
}

export class ListServiceTypesQueryDto {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(EntityStatus)
  status?: EntityStatus;
}
