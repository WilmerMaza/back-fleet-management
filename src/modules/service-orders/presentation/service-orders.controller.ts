import {
  Body,
  Controller,
  Delete,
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
import { presentPage } from '../../../shared/common/pagination.js';
import { CurrentContext } from '../../../shared/tenant/current-context.decorator.js';
import type { RequestContext } from '../../../shared/tenant/request-context.js';
import { AddProductUsageUseCase } from '../application/add-product-usage.use-case.js';
import { AddServiceOrderItemUseCase } from '../application/add-service-order-item.use-case.js';
import { ChangeServiceOrderStatusUseCase } from '../application/change-service-order-status.use-case.js';
import { CompleteServiceOrderUseCase } from '../application/complete-service-order.use-case.js';
import { CreateServiceOrderUseCase } from '../application/create-service-order.use-case.js';
import { GetServiceOrderUseCase } from '../application/get-service-order.use-case.js';
import { ListServiceOrdersUseCase } from '../application/list-service-orders.use-case.js';
import { RemoveProductUsageUseCase } from '../application/remove-product-usage.use-case.js';
import { UpdateProductUsageUseCase } from '../application/update-product-usage.use-case.js';
import { UpdateServiceOrderUseCase } from '../application/update-service-order.use-case.js';
import {
  AddProductUsageDto,
  AddServiceOrderItemDto,
  ChangeStatusDto,
  CreateServiceOrderDto,
  ListServiceOrdersQueryDto,
  UpdateProductUsageDto,
  UpdateServiceOrderDto,
} from './dto/service-order.dto.js';
import { presentServiceOrder } from './service-order.presenter.js';

@Controller('businesses/:businessId/service-orders')
@UseGuards(AuthGuard)
export class ServiceOrdersController {
  constructor(
    private readonly listOrders: ListServiceOrdersUseCase,
    private readonly getOrder: GetServiceOrderUseCase,
    private readonly createOrder: CreateServiceOrderUseCase,
    private readonly updateOrder: UpdateServiceOrderUseCase,
    private readonly changeStatus: ChangeServiceOrderStatusUseCase,
    private readonly completeOrder: CompleteServiceOrderUseCase,
    private readonly addItem: AddServiceOrderItemUseCase,
    private readonly addProductUsage: AddProductUsageUseCase,
    private readonly updateProductUsage: UpdateProductUsageUseCase,
    private readonly removeProductUsage: RemoveProductUsageUseCase,
  ) {}

  @Get()
  @RequirePermission(Permission.OrdersRead)
  async list(
    @Param('businessId') businessId: string,
    @Query() query: ListServiceOrdersQueryDto,
  ) {
    const result = await this.listOrders.execute(businessId, query);
    return presentPage(
      result.items.map(presentServiceOrder),
      result.total,
      result.page,
      result.pageSize,
    );
  }

  @Get(':id')
  @RequirePermission(Permission.OrdersRead)
  async get(@Param('businessId') businessId: string, @Param('id') id: string) {
    return presentServiceOrder(await this.getOrder.execute(businessId, id));
  }

  @Post()
  @RequirePermission(Permission.OrdersWrite)
  async create(
    @Param('businessId') businessId: string,
    @Body() body: CreateServiceOrderDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentServiceOrder(
      await this.createOrder.execute({
        businessId,
        actorId: ctx.userId,
        ...body,
      }),
    );
  }

  @Patch(':id')
  @RequirePermission(Permission.OrdersWrite)
  async update(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: UpdateServiceOrderDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentServiceOrder(
      await this.updateOrder.execute(businessId, id, ctx.userId, body),
    );
  }

  @Post(':id/status')
  @RequirePermission(Permission.OrdersWrite)
  async status(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: ChangeStatusDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentServiceOrder(
      await this.changeStatus.execute(businessId, id, ctx.userId, body.status),
    );
  }

  @Post(':id/complete')
  @RequirePermission(Permission.OrdersComplete)
  async complete(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentServiceOrder(
      await this.completeOrder.execute({
        businessId,
        orderId: id,
        actorId: ctx.userId,
      }),
    );
  }

  @Post(':id/items')
  @RequirePermission(Permission.OrdersWrite)
  async createItem(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: AddServiceOrderItemDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentServiceOrder(
      await this.addItem.execute({
        businessId,
        orderId: id,
        actorId: ctx.userId,
        item: {
          serviceTypeId: body.serviceTypeId,
          notes: body.notes,
          origin: 'ADDITIONAL',
          executionStatus: 'PENDING_AUTHORIZATION',
          productUsages: (body.productUsages ?? []).map((u) => ({
            productId: u.productId,
            quantity: u.quantity,
            unit: u.unit,
            quantityConsumed: u.quantityConsumed,
            unitPrice: u.unitPrice,
          })),
        },
      }),
    );
  }

  @Post(':id/items/:itemId/product-usages')
  @RequirePermission(Permission.OrdersWrite)
  async createProductUsage(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: AddProductUsageDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentServiceOrder(
      await this.addProductUsage.execute({
        businessId,
        orderId: id,
        itemId,
        actorId: ctx.userId,
        productId: body.productId,
        quantity: body.quantity,
        unit: body.unit,
        unitPrice: body.unitPrice,
      }),
    );
  }

  @Patch(':id/items/:itemId/product-usages/:productId')
  @RequirePermission(Permission.OrdersWrite)
  async patchProductUsage(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Param('productId') productId: string,
    @Body() body: UpdateProductUsageDto,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentServiceOrder(
      await this.updateProductUsage.execute({
        businessId,
        orderId: id,
        itemId,
        productId,
        actorId: ctx.userId,
        patch: {
          productId: body.productId,
          quantity: body.quantity,
          unit: body.unit,
          unitPrice: body.unitPrice,
        },
      }),
    );
  }

  @Delete(':id/items/:itemId/product-usages/:productId')
  @RequirePermission(Permission.OrdersWrite)
  async deleteProductUsage(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Param('productId') productId: string,
    @CurrentContext() ctx: RequestContext,
  ) {
    return presentServiceOrder(
      await this.removeProductUsage.execute({
        businessId,
        orderId: id,
        itemId,
        productId,
        actorId: ctx.userId,
      }),
    );
  }
}
