/**
 * HTTP de roles por negocio (contrato 18): listado, detalle, alta, edición y
 * eliminación de roles personalizados.
 *
 * Límites de longitud alineados a las columnas de `roles` (name 120,
 * description 255). Eliminar usa `roles.write`: el catálogo aún no tiene
 * `roles.delete` (gap documentado en el contrato).
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { AuthGuard } from '../../../shared/authorization/auth.guard.js';
import { RequirePermission } from '../../../shared/authorization/require-permission.decorator.js';
import { Permission } from '../../../shared/authorization/permissions.js';
import { CreateRoleUseCase } from '../application/create-role.use-case.js';
import { DeleteRoleUseCase } from '../application/delete-role.use-case.js';
import { GetRoleUseCase } from '../application/get-role.use-case.js';
import { ListRolesUseCase } from '../application/list-roles.use-case.js';
import { UpdateRoleUseCase } from '../application/update-role.use-case.js';

class CreateRoleDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;

  @IsArray()
  @IsString({ each: true })
  permissionCodes!: string[];
}

class UpdateRoleDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(255)
  description?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissionCodes?: string[];
}

@Controller('businesses/:businessId/roles')
@UseGuards(AuthGuard)
export class RolesController {
  constructor(
    private readonly listRoles: ListRolesUseCase,
    private readonly getRole: GetRoleUseCase,
    private readonly createRole: CreateRoleUseCase,
    private readonly updateRole: UpdateRoleUseCase,
    private readonly deleteRole: DeleteRoleUseCase,
  ) {}

  @Get()
  @RequirePermission(Permission.RolesRead)
  list(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.listRoles.execute(businessId).then((data) => ({ data }));
  }

  @Get(':roleId')
  @RequirePermission(Permission.RolesRead)
  get(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('roleId', ParseUUIDPipe) roleId: string,
  ) {
    return this.getRole.execute(businessId, roleId).then((data) => ({ data }));
  }

  @Post()
  @RequirePermission(Permission.RolesWrite)
  create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() body: CreateRoleDto,
  ) {
    return this.createRole
      .execute({
        businessId,
        code: body.code,
        name: body.name,
        description: body.description,
        permissionCodes: body.permissionCodes,
      })
      .then((data) => ({ data }));
  }

  @Patch(':roleId')
  @RequirePermission(Permission.RolesWrite)
  update(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('roleId', ParseUUIDPipe) roleId: string,
    @Body() body: UpdateRoleDto,
  ) {
    return this.updateRole
      .execute({
        businessId,
        roleId,
        name: body.name,
        description: body.description,
        permissionCodes: body.permissionCodes,
      })
      .then((data) => ({ data }));
  }

  @Delete(':roleId')
  @HttpCode(204)
  @RequirePermission(Permission.RolesWrite)
  async remove(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('roleId', ParseUUIDPipe) roleId: string,
  ): Promise<void> {
    await this.deleteRole.execute(businessId, roleId);
  }
}
