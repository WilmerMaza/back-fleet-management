/**
 * Agrega un servicio ADDITIONAL a una orden editable.
 *
 * Contrato 16: origin ADDITIONAL + PENDING_AUTHORIZATION.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Errors } from '../../../shared/common/app-error.js';
import { SERVICE_ORDER_REPOSITORY } from '../service-orders.tokens.js';
import type {
  CreateOrderItemInput,
  ServiceOrderRepository,
} from './ports/service-order.repository.js';

@Injectable()
export class AddServiceOrderItemUseCase {
  constructor(
    @Inject(SERVICE_ORDER_REPOSITORY) private readonly orders: ServiceOrderRepository,
  ) {}

  async execute(input: {
    businessId: string;
    orderId: string;
    actorId: string;
    item: CreateOrderItemInput;
  }) {
    if (!input.item?.serviceTypeId) {
      throw Errors.invalidMovement('Debes indicar el tipo de servicio.');
    }
    return this.orders.addItem(
      input.businessId,
      input.orderId,
      input.actorId,
      input.item,
    );
  }
}
