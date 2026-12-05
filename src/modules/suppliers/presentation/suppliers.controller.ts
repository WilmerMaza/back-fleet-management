/**
 * HTTP del catálogo de proveedores por negocio.
 */
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../../../shared/authorization/auth.guard.js';
import { Permission } from '../../../shared/authorization/permissions.js';
import { RequirePermission } from '../../../shared/authorization/require-permission.decorator.js';
import { CurrentContext } from '../../../shared/tenant/current-context.decorator.js';
import type { RequestContext } from '../../../shared/tenant/request-context.js';
import { ChangeSupplierStatusUseCase } from '../application/change-supplier-status.use-case.js';
import { CreateSupplierUseCase } from '../application/create-supplier.use-case.js';
import { GetSupplierUseCase } from '../application/get-supplier.use-case.js';
import { ListSuppliersUseCase } from '../application/list-suppliers.use-case.js';
import { UpdateSupplierUseCase } from '../application/update-supplier.use-case.js';
import {
  ChangeSupplierStatusDto,
  CreateSupplierDto,
  ListSuppliersQueryDto,
  UpdateSupplierDto,
} from './dto/supplier.dto.js';
import { presentSupplier } from './supplier.presenter.js';

@Controller('businesses/:businessId/suppliers')
@UseGuards(AuthGuard)
export class SuppliersController {
  constructor(
    private readonly listSuppliers: ListSuppliersUseCase,
    private readonly getSupplier: GetSupplierUseCase,
    private readonly createSupplier: CreateSupplierUseCase,
    private readonly updateSupplier: UpdateSupplierUseCase,
    private readonly changeStatus: ChangeSupplierStatusUseCase,
  ) {}

  @Get()
  @RequirePermission(Permission.SuppliersRead)
  async list(
    @Param('businessId') businessId: string,
    @Query() query: ListSuppliersQueryDto,
  ) {
    const rows = await this.listSuppliers.execute(businessId, {
      search: query.search,
      activeOnly: query.activeOnly,
    });
    return { data: rows.map(presentSupplier) };
  }

  @Get(':id')
  @RequirePermission(Permission.SuppliersRead)
  async get(@Param('businessId') businessId: string, @Param('id') id: string) {
    return presentSupplier(await this.getSupplier.execute(businessId, id));
  }

  @Post()
  @RequirePermission(Permission.SuppliersWrite)
  async create(
    @Param('businessId') businessId: string,
    @Body() body: CreateSupplierDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentSupplier(
      await this.createSupplier.execute({
        businessId,
        actorId: ctx.userId,
        ...body,
      }),
    );
  }

  @Patch(':id')
  @RequirePermission(Permission.SuppliersWrite)
  async patch(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: UpdateSupplierDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentSupplier(
      await this.updateSupplier.execute(businessId, id, ctx.userId, body),
    );
  }

  @Post(':id/status')
  @RequirePermission(Permission.SuppliersWrite)
  async status(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: ChangeSupplierStatusDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentSupplier(
      await this.changeStatus.execute(businessId, id, ctx.userId, body.isActive),
    );
  }
}
