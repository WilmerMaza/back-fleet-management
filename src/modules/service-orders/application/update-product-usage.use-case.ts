/**
 * Actualiza cantidad prevista o sustituye el producto de una línea.
 *
 * No mueve stock.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { SERVICE_ORDER_REPOSITORY } from '../service-orders.tokens.js';
import type { ServiceOrderRepository } from './ports/service-order.repository.js';

@Injectable()
export class UpdateProductUsageUseCase {
  constructor(
    @Inject(SERVICE_ORDER_REPOSITORY) private readonly orders: ServiceOrderRepository,
  ) {}

  async execute(input: {
    businessId: string;
    orderId: string;
    itemId: string;
    productId: string;
    actorId: string;
    patch: {
      productId?: string;
      quantity?: string;
      unit?: string;
      unitPrice?: string;
    };
  }) {
    if (
      input.patch.quantity == null &&
      input.patch.productId == null &&
      input.patch.unit == null &&
      input.patch.unitPrice == null
    ) {
      throw Errors.invalidMovement('No hay cambios para aplicar.');
    }
    return this.orders.updateProductUsage(
      input.businessId,
      input.orderId,
      input.itemId,
      input.productId,
      input.actorId,
      input.patch,
    );
  }
}
