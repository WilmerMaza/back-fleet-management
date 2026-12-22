/**
 * HTTP cabina del módulo de fidelización (sin PassKit web service).
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '../../../shared/authorization/auth.guard.js';
import { Permission } from '../../../shared/authorization/permissions.js';
import { RequirePermission } from '../../../shared/authorization/require-permission.decorator.js';
import { CurrentContext } from '../../../shared/tenant/current-context.decorator.js';
import type { RequestContext } from '../../../shared/tenant/request-context.js';
import { ChangeLoyaltyProgramStatusUseCase } from '../application/change-program-status.use-case.js';
import { CreateLoyaltyProgramUseCase } from '../application/create-program.use-case.js';
import { EnrollLoyaltyCustomerUseCase } from '../application/enroll-customer.use-case.js';
import { GetLoyaltyCardUseCase } from '../application/get-card.use-case.js';
import { GetLoyaltyProgramUseCase } from '../application/get-program.use-case.js';
import { ListCustomerLoyaltyEnrollmentsUseCase } from '../application/list-customer-enrollments.use-case.js';
import { ListLoyaltyProgramsUseCase } from '../application/list-programs.use-case.js';
import { ListLoyaltyRewardsUseCase } from '../application/list-rewards.use-case.js';
import { ListLoyaltyVisitsUseCase } from '../application/list-visits.use-case.js';
import { LookupLoyaltyCardsByDocumentUseCase } from '../application/lookup-cards-by-document.use-case.js';
import { RecordLoyaltyVisitUseCase } from '../application/record-visit.use-case.js';
import { RedeemLoyaltyRewardUseCase } from '../application/redeem-reward.use-case.js';
import { UpdateLoyaltyProgramUseCase } from '../application/update-program.use-case.js';
import { RemoveLoyaltyStampBackgroundUseCase } from '../application/remove-stamp-background.use-case.js';
import { UploadLoyaltyStampBackgroundUseCase } from '../application/upload-stamp-background.use-case.js';
import { UpsertLoyaltyPassDesignUseCase } from '../application/upsert-pass-design.use-case.js';
import { VoidLoyaltyVisitUseCase } from '../application/void-visit.use-case.js';
import { STAMP_BACKGROUND_MAX_BYTES } from '../domain/stamp-background.js';
import { PreviewLoyaltyPassDesignUseCase } from '../application/pass-design-images.use-cases.js';
import {
  GetLoyaltyProgramPublicationUseCase,
  PublishLoyaltyPassDesignUseCase,
  SyncProgramWalletPassesUseCase,
} from '../application/pass-design-publication.use-cases.js';
import {
  ChangeProgramStatusDto,
  CreateProgramDto,
  EnrollCustomerDto,
  ListProgramsQueryDto,
  ListVisitsQueryDto,
  LookupCardsQueryDto,
  PassDesignDto,
  PassDesignPreviewDto,
  PublishPassDesignDto,
  RecordVisitDto,
  RedeemRewardDto,
  SyncProgramPassesDto,
  UpdateProgramDto,
  VoidVisitDto,
} from './dto/loyalty.dto.js';
import {
  presentCard,
  presentCardLookup,
  presentEnrollment,
  presentPassDesign,
  presentProgram,
  presentPublication,
  presentReward,
  presentVisit,
} from './loyalty.presenter.js';

interface UploadedImage {
  buffer: Buffer;
}

@Controller('businesses/:businessId/loyalty')
@UseGuards(AuthGuard)
export class LoyaltyController {
  constructor(
    private readonly listPrograms: ListLoyaltyProgramsUseCase,
    private readonly getProgram: GetLoyaltyProgramUseCase,
    private readonly createProgram: CreateLoyaltyProgramUseCase,
    private readonly updateProgram: UpdateLoyaltyProgramUseCase,
    private readonly changeStatus: ChangeLoyaltyProgramStatusUseCase,
    private readonly upsertDesign: UpsertLoyaltyPassDesignUseCase,
    private readonly uploadStampBackground: UploadLoyaltyStampBackgroundUseCase,
    private readonly removeStampBackground: RemoveLoyaltyStampBackgroundUseCase,
    private readonly enroll: EnrollLoyaltyCustomerUseCase,
    private readonly listEnrollments: ListCustomerLoyaltyEnrollmentsUseCase,
    private readonly getCard: GetLoyaltyCardUseCase,
    private readonly lookupCardsByDocument: LookupLoyaltyCardsByDocumentUseCase,
    private readonly listVisits: ListLoyaltyVisitsUseCase,
    private readonly listRewards: ListLoyaltyRewardsUseCase,
    private readonly recordVisit: RecordLoyaltyVisitUseCase,
    private readonly voidVisit: VoidLoyaltyVisitUseCase,
    private readonly redeemReward: RedeemLoyaltyRewardUseCase,
    private readonly previewPassDesign: PreviewLoyaltyPassDesignUseCase,
    private readonly getPublication: GetLoyaltyProgramPublicationUseCase,
    private readonly publishDesign: PublishLoyaltyPassDesignUseCase,
    private readonly syncProgramPasses: SyncProgramWalletPassesUseCase,
  ) {}

  @Get('programs')
  @RequirePermission(Permission.LoyaltyRead)
  async programs(
    @Param('businessId') businessId: string,
    @Query() query: ListProgramsQueryDto,
  ) {
    const rows = await this.listPrograms.execute(businessId, {
      status: query.status,
      search: query.search,
    });
    return { data: rows.map(presentProgram) };
  }

  @Get('programs/:programId')
  @RequirePermission(Permission.LoyaltyRead)
  async program(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
  ) {
    return presentProgram(await this.getProgram.execute(businessId, programId));
  }

  @Post('programs')
  @RequirePermission(Permission.LoyaltyWrite)
  async create(
    @Param('businessId') businessId: string,
    @Body() body: CreateProgramDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentProgram(
      await this.createProgram.execute({
        businessId,
        actorId: ctx.userId,
        ...body,
      }),
    );
  }

  @Patch('programs/:programId')
  @RequirePermission(Permission.LoyaltyWrite)
  async patch(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
    @Body() body: UpdateProgramDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentProgram(
      await this.updateProgram.execute({
        businessId,
        programId,
        actorId: ctx.userId,
        ...body,
      }),
    );
  }

  @Post('programs/:programId/status')
  @RequirePermission(Permission.LoyaltyWrite)
  async status(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
    @Body() body: ChangeProgramStatusDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentProgram(
      await this.changeStatus.execute({
        businessId,
        programId,
        actorId: ctx.userId,
        status: body.status,
      }),
    );
  }

  @Get('programs/:programId/pass-design')
  @RequirePermission(Permission.LoyaltyRead)
  async getDesign(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
  ) {
    const program = await this.getProgram.execute(businessId, programId);
    return program.passDesign
      ? presentPassDesign(program.passDesign)
      : null;
  }

  /** Guarda el borrador. No cambia las tarjetas emitidas (ver `publication`). */
  @Put('programs/:programId/pass-design')
  @RequirePermission(Permission.LoyaltyWrite)
  async putDesign(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
    @Body() body: PassDesignDto,
  ) {
    return presentPassDesign(
      await this.upsertDesign.execute({ businessId, programId, ...body }),
    );
  }

  /** SVG de los sellos con el mismo renderizador que Wallet, sin guardar nada. */
  @Post('programs/:programId/pass-design/preview')
  @RequirePermission(Permission.LoyaltyRead)
  @HttpCode(200)
  @Header('Content-Type', 'image/svg+xml')
  @Header('Cache-Control', 'no-store')
  async previewDesign(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
    @Body() body: PassDesignPreviewDto,
  ): Promise<string> {
    return this.previewPassDesign.execute({ businessId, programId, ...body });
  }

  @Get('programs/:programId/publication')
  @RequirePermission(Permission.LoyaltyRead)
  async publication(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
  ) {
    return presentPublication(await this.getPublication.execute({ businessId, programId }));
  }

  /** Publica el borrador `revision` y actualiza los pases emitidos. */
  @Post('programs/:programId/publication')
  @RequirePermission(Permission.LoyaltyWrite)
  @HttpCode(200)
  async publish(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
    @Body() body: PublishPassDesignDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    const result = await this.publishDesign.execute({
      businessId,
      programId,
      actorId: ctx.userId,
      revision: body.revision,
    });
    return {
      affectedPasses: result.affectedPasses,
      sync: result.sync,
      publication: presentPublication(
        await this.getPublication.execute({ businessId, programId }),
      ),
    };
  }

  /** Continúa con los pases pendientes o reintenta los fallidos. */
  @Post('programs/:programId/publication/sync')
  @RequirePermission(Permission.LoyaltyWrite)
  @HttpCode(200)
  async syncPublication(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
    @Body() body: SyncProgramPassesDto,
  ) {
    const sync = await this.syncProgramPasses.execute({
      businessId,
      programId,
      includeFailed: body.includeFailed,
    });
    return {
      sync,
      publication: presentPublication(
        await this.getPublication.execute({ businessId, programId }),
      ),
    };
  }

  /** Foto de fondo del hero de sellos (multipart, campo `file`). */
  @Put('programs/:programId/pass-design/stamp-background')
  @RequirePermission(Permission.LoyaltyWrite)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: STAMP_BACKGROUND_MAX_BYTES, files: 1 } }),
  )
  async putStampBackground(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return presentPassDesign(
      await this.uploadStampBackground.execute({ businessId, programId, file: file?.buffer }),
    );
  }

  @Delete('programs/:programId/pass-design/stamp-background')
  @RequirePermission(Permission.LoyaltyWrite)
  async deleteStampBackground(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
  ) {
    return presentPassDesign(
      await this.removeStampBackground.execute({ businessId, programId }),
    );
  }

  @Post('programs/:programId/enrollments')
  @RequirePermission(Permission.LoyaltyWrite)
  async enrollCustomer(
    @Param('businessId') businessId: string,
    @Param('programId') programId: string,
    @Body() body: EnrollCustomerDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentEnrollment(
      await this.enroll.execute({
        businessId,
        programId,
        customerId: body.customerId,
        actorId: ctx.userId,
        source: body.source,
      }),
    );
  }

  @Get('customers/:customerId/enrollments')
  @RequirePermission(Permission.LoyaltyRead)
  async customerEnrollments(
    @Param('businessId') businessId: string,
    @Param('customerId') customerId: string,
  ) {
    const rows = await this.listEnrollments.execute(businessId, customerId);
    return { data: rows.map(presentEnrollment) };
  }

  /** Cabina: cédula / NIT escrito o leído del QR del pase. */
  @Get('cards')
  @RequirePermission(Permission.LoyaltyRead)
  async lookupCards(
    @Param('businessId') businessId: string,
    @Query() query: LookupCardsQueryDto,
  ) {
    const rows = await this.lookupCardsByDocument.execute(businessId, query.document);
    return { data: rows.map(presentCardLookup) };
  }

  @Get('cards/:cardId')
  @RequirePermission(Permission.LoyaltyRead)
  async card(
    @Param('businessId') businessId: string,
    @Param('cardId') cardId: string,
  ) {
    return presentCard(await this.getCard.execute(businessId, cardId));
  }

  @Get('cards/:cardId/visits')
  @RequirePermission(Permission.LoyaltyRead)
  async visits(
    @Param('businessId') businessId: string,
    @Param('cardId') cardId: string,
    @Query() query: ListVisitsQueryDto,
  ) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const result = await this.listVisits.execute(
      businessId,
      cardId,
      page,
      pageSize,
    );
    return {
      data: result.items.map(presentVisit),
      meta: { total: result.total, page, pageSize },
    };
  }

  @Post('cards/:cardId/visits')
  @RequirePermission(Permission.LoyaltyWrite)
  async postVisit(
    @Param('businessId') businessId: string,
    @Param('cardId') cardId: string,
    @Body() body: RecordVisitDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    const result = await this.recordVisit.execute({
      businessId,
      cardId,
      actorId: ctx.userId,
      idempotencyKey: body.idempotencyKey,
      source: body.source,
      occurredAt: body.occurredAt,
    });
    return {
      visit: presentVisit(result.visit),
      card: presentCard(result.card),
      reward: result.reward ? presentReward(result.reward) : null,
      replayed: result.replayed,
    };
  }

  @Get('cards/:cardId/rewards')
  @RequirePermission(Permission.LoyaltyRead)
  async rewards(
    @Param('businessId') businessId: string,
    @Param('cardId') cardId: string,
  ) {
    const rows = await this.listRewards.execute(businessId, cardId);
    return { data: rows.map(presentReward) };
  }

  @Post('visits/:visitId/void')
  @RequirePermission(Permission.LoyaltyVoidVisit)
  async void(
    @Param('businessId') businessId: string,
    @Param('visitId') visitId: string,
    @Body() body: VoidVisitDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    const result = await this.voidVisit.execute({
      businessId,
      visitId,
      actorId: ctx.userId,
      reason: body.reason,
    });
    return {
      visit: presentVisit(result.visit),
      card: presentCard(result.card),
    };
  }

  @Post('rewards/:rewardId/redeem')
  @RequirePermission(Permission.LoyaltyRedeem)
  async redeem(
    @Param('businessId') businessId: string,
    @Param('rewardId') rewardId: string,
    @Body() body: RedeemRewardDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentReward(
      await this.redeemReward.execute({
        businessId,
        rewardId,
        actorId: ctx.userId,
        notes: body.notes,
      }),
    );
  }
}
