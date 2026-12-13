/**
 * Módulo greenfield de fidelización por visitas (Wallet opcional en etapas siguientes).
 */
import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { ChangeLoyaltyProgramStatusUseCase } from './application/change-program-status.use-case.js';
import { CreateLoyaltyProgramUseCase } from './application/create-program.use-case.js';
import { EnrollLoyaltyCustomerUseCase } from './application/enroll-customer.use-case.js';
import { GetLoyaltyCardUseCase } from './application/get-card.use-case.js';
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
import { IssueWalletPassUseCase } from './application/issue-wallet-pass.use-case.js';
import { PrismaLoyaltyRepository } from './infrastructure/persistence/prisma-loyalty.repository.js';
import { PrismaLoyaltyUnitOfWork } from './infrastructure/persistence/prisma-unit-of-work.js';
import { LoyaltyController } from './presentation/loyalty.controller.js';
import { LoyaltyPublicController } from './presentation/loyalty-public.controller.js';
import { LoyaltyWalletController } from './presentation/loyalty-wallet.controller.js';
import { LOYALTY_REPOSITORY, LOYALTY_UNIT_OF_WORK } from './loyalty.tokens.js';

@Module({
  imports: [AuditModule],
  controllers: [LoyaltyController, LoyaltyWalletController, LoyaltyPublicController],
  providers: [
    { provide: LOYALTY_REPOSITORY, useClass: PrismaLoyaltyRepository },
    { provide: LOYALTY_UNIT_OF_WORK, useClass: PrismaLoyaltyUnitOfWork },
    ListLoyaltyProgramsUseCase,
    GetLoyaltyProgramUseCase,
    CreateLoyaltyProgramUseCase,
    UpdateLoyaltyProgramUseCase,
    ChangeLoyaltyProgramStatusUseCase,
    UpsertLoyaltyPassDesignUseCase,
    EnrollLoyaltyCustomerUseCase,
    ListCustomerLoyaltyEnrollmentsUseCase,
    GetLoyaltyCardUseCase,
    ListLoyaltyVisitsUseCase,
    ListLoyaltyRewardsUseCase,
    RecordLoyaltyVisitUseCase,
    VoidLoyaltyVisitUseCase,
    RedeemLoyaltyRewardUseCase,
    IssueWalletPassUseCase,
    GetAddToWalletQrUseCase,
    GetCardRegistrationQrUseCase,
    GetPublicLoyaltyCardUseCase,
  ],
  exports: [LOYALTY_REPOSITORY],
})
export class LoyaltyModule {}
