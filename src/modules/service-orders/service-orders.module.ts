import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { MaintenanceModule } from '../maintenance/maintenance.module.js';
import { AddProductUsageUseCase } from './application/add-product-usage.use-case.js';
import { AddServiceOrderItemUseCase } from './application/add-service-order-item.use-case.js';
import { ChangeServiceOrderStatusUseCase } from './application/change-service-order-status.use-case.js';
import { CompleteServiceOrderUseCase } from './application/complete-service-order.use-case.js';
import { CreateServiceOrderUseCase } from './application/create-service-order.use-case.js';
import { GetServiceOrderUseCase } from './application/get-service-order.use-case.js';
import { ListServiceOrdersUseCase } from './application/list-service-orders.use-case.js';
import { RemoveProductUsageUseCase } from './application/remove-product-usage.use-case.js';
import { UpdateProductUsageUseCase } from './application/update-product-usage.use-case.js';
import { UpdateServiceOrderUseCase } from './application/update-service-order.use-case.js';
import { InventoryStockAdapter } from './infrastructure/adapters/inventory-stock.adapter.js';
import { VehicleMileageAdapter } from './infrastructure/adapters/vehicle-mileage.adapter.js';
import { PrismaServiceOrderRepository } from './infrastructure/persistence/prisma-service-order.repository.js';
import { PrismaUnitOfWork } from './infrastructure/persistence/prisma-unit-of-work.js';
import { ServiceOrdersController } from './presentation/service-orders.controller.js';
import {
  INVENTORY_STOCK_PORT,
  SERVICE_ORDER_REPOSITORY,
  UNIT_OF_WORK,
  VEHICLE_MILEAGE_PORT,
} from './service-orders.tokens.js';

@Module({
  imports: [InventoryModule, AuditModule, MaintenanceModule],
  controllers: [ServiceOrdersController],
  providers: [
    { provide: UNIT_OF_WORK, useClass: PrismaUnitOfWork },
    { provide: SERVICE_ORDER_REPOSITORY, useClass: PrismaServiceOrderRepository },
    { provide: INVENTORY_STOCK_PORT, useClass: InventoryStockAdapter },
    { provide: VEHICLE_MILEAGE_PORT, useClass: VehicleMileageAdapter },
    ListServiceOrdersUseCase,
    GetServiceOrderUseCase,
    CreateServiceOrderUseCase,
    UpdateServiceOrderUseCase,
    ChangeServiceOrderStatusUseCase,
    CompleteServiceOrderUseCase,
    AddServiceOrderItemUseCase,
    AddProductUsageUseCase,
    UpdateProductUsageUseCase,
    RemoveProductUsageUseCase,
  ],
  exports: [CompleteServiceOrderUseCase],
})
export class ServiceOrdersModule {}
