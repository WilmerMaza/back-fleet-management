/**
 * Marca blanca del negocio activo (contrato 27): consultar, guardar,
 * restaurar KONTI y subir/quitar logo e isotipo (multipart, campo `file`).
 * Solo ADMIN (`settings.branding`); el resto de usuarios recibe la marca en
 * la sesión.
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Errors } from '../../../shared/common/app-error.js';
import { AuthGuard } from '../../../shared/authorization/auth.guard.js';
import { Permission } from '../../../shared/authorization/permissions.js';
import { RequirePermission } from '../../../shared/authorization/require-permission.decorator.js';
import { CurrentContext } from '../../../shared/tenant/current-context.decorator.js';
import type { RequestContext } from '../../../shared/tenant/request-context.js';
import { BusinessBrandingReader } from '../application/business-branding.reader.js';
import { RemoveBrandAssetUseCase } from '../application/remove-brand-asset.use-case.js';
import { ResetBusinessBrandingUseCase } from '../application/reset-business-branding.use-case.js';
import { UpdateBusinessBrandingUseCase } from '../application/update-business-branding.use-case.js';
import { UploadBrandAssetUseCase } from '../application/upload-brand-asset.use-case.js';
import {
  BRAND_ASSET_MAX_BYTES,
  isBrandAssetKind,
  type BrandAssetKind,
} from '../domain/brand-asset.js';
import { UpdateBusinessBrandingDto } from './dto/business-branding.dto.js';

interface UploadedImage {
  buffer: Buffer;
}

function parseKind(kind: string): BrandAssetKind {
  if (!isBrandAssetKind(kind)) {
    throw Errors.brandingAssetInvalid('Tipo de archivo de marca inválido (logo | symbol).', { kind });
  }
  return kind;
}

@Controller('businesses/:businessId/branding')
@UseGuards(AuthGuard)
export class BrandingController {
  constructor(
    private readonly reader: BusinessBrandingReader,
    private readonly updateBranding: UpdateBusinessBrandingUseCase,
    private readonly resetBranding: ResetBusinessBrandingUseCase,
    private readonly uploadAsset: UploadBrandAssetUseCase,
    private readonly removeAsset: RemoveBrandAssetUseCase,
  ) {}

  @Get()
  @RequirePermission(Permission.SettingsBranding)
  get(@Param('businessId') businessId: string) {
    return this.reader.get(businessId);
  }

  @Put()
  @RequirePermission(Permission.SettingsBranding)
  update(
    @Param('businessId') businessId: string,
    @Body() body: UpdateBusinessBrandingDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return this.updateBranding.execute({
      businessId,
      actorId: ctx.userId,
      displayName: body.displayName,
      primaryColor: body.primaryColor,
      accentColor: body.accentColor,
      sidebarColor: body.sidebarColor,
    });
  }

  @Delete()
  @RequirePermission(Permission.SettingsBranding)
  reset(@Param('businessId') businessId: string, @CurrentContext() ctx: RequestContext) {
    return this.resetBranding.execute({ businessId, actorId: ctx.userId });
  }

  @Put('assets/:kind')
  @RequirePermission(Permission.SettingsBranding)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: BRAND_ASSET_MAX_BYTES, files: 1 } }),
  )
  upload(
    @Param('businessId') businessId: string,
    @Param('kind') kind: string,
    @UploadedFile() file: UploadedImage | undefined,
    @CurrentContext() ctx: RequestContext,
  ) {
    return this.uploadAsset.execute({
      businessId,
      actorId: ctx.userId,
      kind: parseKind(kind),
      file: file?.buffer,
    });
  }

  @Delete('assets/:kind')
  @RequirePermission(Permission.SettingsBranding)
  remove(
    @Param('businessId') businessId: string,
    @Param('kind') kind: string,
    @CurrentContext() ctx: RequestContext,
  ) {
    return this.removeAsset.execute({ businessId, actorId: ctx.userId, kind: parseKind(kind) });
  }
}
