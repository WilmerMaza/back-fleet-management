/**
 * Agrega un producto previsto a un ítem de orden editable.
 *
 * No mueve stock (contrato comercial pendiente / doc 05).
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { SERVICE_ORDER_REPOSITORY } from '../service-orders.tokens.js';
import type { ServiceOrderRepository } from './ports/service-order.repository.js';

@Injectable()
export class AddProductUsageUseCase {
  constructor(
    @Inject(SERVICE_ORDER_REPOSITORY) private readonly orders: ServiceOrderRepository,
  ) {}

  async execute(input: {
    businessId: string;
    orderId: string;
    itemId: string;
    actorId: string;
    productId: string;
    quantity: string;
    unit?: string;
    unitPrice?: string;
  }) {
    if (!input.productId) {
      throw Errors.invalidMovement('Debes indicar el producto.');
    }
    return this.orders.addProductUsage(
      input.businessId,
      input.orderId,
      input.itemId,
      input.actorId,
      {
        productId: input.productId,
        quantity: input.quantity,
        unit: input.unit,
        unitPrice: input.unitPrice,
      },
    );
  }
}
