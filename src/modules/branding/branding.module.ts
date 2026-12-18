/**
 * Marca blanca por negocio (greenfield). Exporta `BusinessBrandingReader`
 * para que el portal incluya la marca en su sesión. Logo e isotipo se
 * guardan en R2 vía `StorageModule`.
 */
import { Module } from '@nestjs/common';
import { StorageModule } from '../../shared/storage/storage.module.js';
import { BrandAssetFiles } from './application/brand-asset-files.js';
import { BusinessBrandingReader } from './application/business-branding.reader.js';
import { RemoveBrandAssetUseCase } from './application/remove-brand-asset.use-case.js';
import { ResetBusinessBrandingUseCase } from './application/reset-business-branding.use-case.js';
import { UpdateBusinessBrandingUseCase } from './application/update-business-branding.use-case.js';
import { UploadBrandAssetUseCase } from './application/upload-brand-asset.use-case.js';
import { BRAND_ASSET_IMAGE_PROCESSOR, BUSINESS_BRANDING_REPOSITORY } from './branding.tokens.js';
import { SharpBrandAssetImageProcessor } from './infrastructure/images/sharp-brand-asset-image.processor.js';
import { PrismaBusinessBrandingRepository } from './infrastructure/persistence/prisma-business-branding.repository.js';
import { BrandingController } from './presentation/branding.controller.js';

@Module({
  imports: [StorageModule],
  controllers: [BrandingController],
  providers: [
    { provide: BUSINESS_BRANDING_REPOSITORY, useClass: PrismaBusinessBrandingRepository },
    { provide: BRAND_ASSET_IMAGE_PROCESSOR, useClass: SharpBrandAssetImageProcessor },
    BrandAssetFiles,
    BusinessBrandingReader,
    UpdateBusinessBrandingUseCase,
    ResetBusinessBrandingUseCase,
    UploadBrandAssetUseCase,
    RemoveBrandAssetUseCase,
  ],
  exports: [BusinessBrandingReader],
})
export class BrandingModule {}
