/**
 * Módulo greenfield de fidelización por visitas + Wallet (Apple/Google).
 */
import { Module } from '@nestjs/common';
import { StorageModule } from '../../shared/storage/storage.module.js';
import { AuditModule } from '../audit/audit.module.js';
import {
  GetLoyaltyProgramPublicationUseCase,
  PublishLoyaltyPassDesignUseCase,
  SyncProgramWalletPassesUseCase,
} from './application/pass-design-publication.use-cases.js';
import {
  PreviewLoyaltyPassDesignUseCase,
  RenderLoyaltyProgramLogoUseCase,
} from './application/pass-design-images.use-cases.js';
import { RemoveLoyaltyStampBackgroundUseCase } from './application/remove-stamp-background.use-case.js';
import { StampBackgroundFiles } from './application/stamp-background-files.js';
import { UploadLoyaltyStampBackgroundUseCase } from './application/upload-stamp-background.use-case.js';
import { SharpStampBackgroundProcessor } from './infrastructure/wallet/sharp-stamp-background.processor.js';
import { StampBackgroundLoader } from './infrastructure/wallet/stamp-background-loader.js';
import { ChangeLoyaltyProgramStatusUseCase } from './application/change-program-status.use-case.js';
import { CreateLoyaltyProgramUseCase } from './application/create-program.use-case.js';
import { EnrollLoyaltyCustomerUseCase } from './application/enroll-customer.use-case.js';
import { GetLoyaltyCardUseCase } from './application/get-card.use-case.js';
import { LookupLoyaltyCardsByDocumentUseCase } from './application/lookup-cards-by-document.use-case.js';
import { GetLoyaltyProgramUseCase } from './application/get-program.use-case.js';
import { ListCustomerLoyaltyEnrollmentsUseCase } from './application/list-customer-enrollments.use-case.js';
import { ListLoyaltyProgramsUseCase } from './application/list-programs.use-case.js';
import { ListLoyaltyRewardsUseCase } from './application/list-rewards.use-case.js';
import { ListLoyaltyVisitsUseCase } from './application/list-visits.use-case.js';
import { RecordLoyaltyVisitUseCase } from './application/record-visit.use-case.js';
import { RedeemLoyaltyRewardUseCase } from './application/redeem-reward.use-case.js';
import { UpdateLoyaltyProgramUseCase } from './application/update-program.use-case.js';
import { UpsertLoyaltyPassDesignUseCase } from './application/upsert-pass-design.use-case.js';
import { VoidLoyaltyVisitUseCase } from './application/void-visit.use-case.js';
import { GetAddToWalletQrUseCase } from './application/get-add-to-wallet-qr.use-case.js';
import { GetCardRegistrationQrUseCase } from './application/get-card-registration-qr.use-case.js';
import { GetPublicLoyaltyCardUseCase } from './application/get-public-card.use-case.js';
import { RenderLoyaltyStampHeroUseCase } from './application/render-loyalty-stamp-hero.use-case.js';
import { IssueWalletPassUseCase } from './application/issue-wallet-pass.use-case.js';
import { SyncWalletPassUseCase } from './application/sync-wallet-pass.use-case.js';
import { PrismaLoyaltyRepository } from './infrastructure/persistence/prisma-loyalty.repository.js';
import { PrismaLoyaltyUnitOfWork } from './infrastructure/persistence/prisma-unit-of-work.js';
import { ApplePassBuilder } from './infrastructure/wallet/apple-pass-builder.js';
import { PassBrandImages } from './infrastructure/wallet/pass-brand-images.js';
import { AppleWalletAdapter } from './infrastructure/wallet/apple-wallet.adapter.js';
import { CompositeWalletService } from './infrastructure/wallet/composite-wallet.service.js';
import { GoogleWalletAdapter } from './infrastructure/wallet/google-wallet.adapter.js';
import { LoyaltyController } from './presentation/loyalty.controller.js';
import { LoyaltyPublicController } from './presentation/loyalty-public.controller.js';
import { LoyaltyWalletController } from './presentation/loyalty-wallet.controller.js';
import { ApplePassKitController } from './presentation/apple-passkit.controller.js';
import {
  LOYALTY_REPOSITORY,
  LOYALTY_UNIT_OF_WORK,
  STAMP_BACKGROUND_IMAGE,
  WALLET_PASS_ISSUER,
  WALLET_PASS_SYNC,
} from './loyalty.tokens.js';

@Module({
  imports: [AuditModule, StorageModule],
  controllers: [
    LoyaltyController,
    LoyaltyWalletController,
    LoyaltyPublicController,
    ApplePassKitController,
  ],
  providers: [
    { provide: LOYALTY_REPOSITORY, useClass: PrismaLoyaltyRepository },
    { provide: LOYALTY_UNIT_OF_WORK, useClass: PrismaLoyaltyUnitOfWork },
    PassBrandImages,
    ApplePassBuilder,
    AppleWalletAdapter,
    GoogleWalletAdapter,
    CompositeWalletService,
    { provide: WALLET_PASS_ISSUER, useExisting: CompositeWalletService },
    { provide: WALLET_PASS_SYNC, useExisting: CompositeWalletService },
    ListLoyaltyProgramsUseCase,
    GetLoyaltyProgramUseCase,
    CreateLoyaltyProgramUseCase,
    UpdateLoyaltyProgramUseCase,
    ChangeLoyaltyProgramStatusUseCase,
    UpsertLoyaltyPassDesignUseCase,
    EnrollLoyaltyCustomerUseCase,
    ListCustomerLoyaltyEnrollmentsUseCase,
    GetLoyaltyCardUseCase,
    LookupLoyaltyCardsByDocumentUseCase,
    ListLoyaltyVisitsUseCase,
    ListLoyaltyRewardsUseCase,
    SyncWalletPassUseCase,
    RecordLoyaltyVisitUseCase,
    VoidLoyaltyVisitUseCase,
    RedeemLoyaltyRewardUseCase,
    IssueWalletPassUseCase,
    GetAddToWalletQrUseCase,
    GetCardRegistrationQrUseCase,
    GetPublicLoyaltyCardUseCase,
    RenderLoyaltyStampHeroUseCase,
    { provide: STAMP_BACKGROUND_IMAGE, useClass: SharpStampBackgroundProcessor },
    StampBackgroundLoader,
    StampBackgroundFiles,
    GetLoyaltyProgramPublicationUseCase,
    SyncProgramWalletPassesUseCase,
    PublishLoyaltyPassDesignUseCase,
    PreviewLoyaltyPassDesignUseCase,
    RenderLoyaltyProgramLogoUseCase,
    UploadLoyaltyStampBackgroundUseCase,
    RemoveLoyaltyStampBackgroundUseCase,
  ],
  exports: [LOYALTY_REPOSITORY],
})
export class LoyaltyModule {}
