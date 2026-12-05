/**
 * Quita una línea de producto de un ítem de orden editable.
 *
 * No mueve stock.
 */
import { Inject, Injectable } from '@nestjs/common';
import { SERVICE_ORDER_REPOSITORY } from '../service-orders.tokens.js';
import type { ServiceOrderRepository } from './ports/service-order.repository.js';

@Injectable()
export class RemoveProductUsageUseCase {
  constructor(
    @Inject(SERVICE_ORDER_REPOSITORY) private readonly orders: ServiceOrderRepository,
  ) {}

  async execute(input: {
    businessId: string;
    orderId: string;
    itemId: string;
    productId: string;
    actorId: string;
  }) {
    return this.orders.removeProductUsage(
      input.businessId,
      input.orderId,
      input.itemId,
      input.productId,
      input.actorId,
    );
  }
}
