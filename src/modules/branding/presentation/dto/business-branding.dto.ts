/**
 * DTO HTTP de la marca blanca (contrato 27). Formato y contraste se
 * revalidan en el caso de uso.
 */
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const HEX = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export class UpdateBusinessBrandingDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  displayName?: string | null;

  @IsString()
  @Matches(HEX, { message: 'primaryColor debe ser un color hex.' })
  primaryColor!: string;

  @IsString()
  @Matches(HEX, { message: 'accentColor debe ser un color hex.' })
  accentColor!: string;

  @IsOptional()
  @IsString()
  @Matches(HEX, { message: 'sidebarColor debe ser un color hex.' })
  sidebarColor?: string | null;
}
