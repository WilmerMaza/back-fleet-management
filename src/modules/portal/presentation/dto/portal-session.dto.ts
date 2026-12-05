import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreatePortalSessionDto {
  @IsString()
  @MinLength(5)
  @MaxLength(20)
  plate!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(40)
  documentNumber!: string;
}

export class SelectPortalSessionDto extends CreatePortalSessionDto {
  @IsUUID()
  businessId!: string;

  @IsUUID()
  vehicleId!: string;
}
