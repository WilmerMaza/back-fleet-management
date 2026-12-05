/**
 * Módulo greenfield de proveedores (catálogo por negocio).
 */
import { Module } from '@nestjs/common';
import { ChangeSupplierStatusUseCase } from './application/change-supplier-status.use-case.js';
import { CreateSupplierUseCase } from './application/create-supplier.use-case.js';
import { GetSupplierUseCase } from './application/get-supplier.use-case.js';
import { ListSuppliersUseCase } from './application/list-suppliers.use-case.js';
import { UpdateSupplierUseCase } from './application/update-supplier.use-case.js';
import { PrismaSupplierRepository } from './infrastructure/persistence/prisma-supplier.repository.js';
import { SuppliersController } from './presentation/suppliers.controller.js';
import { SUPPLIER_REPOSITORY } from './suppliers.tokens.js';

@Module({
  controllers: [SuppliersController],
  providers: [
    { provide: SUPPLIER_REPOSITORY, useClass: PrismaSupplierRepository },
    ListSuppliersUseCase,
    GetSupplierUseCase,
    CreateSupplierUseCase,
    UpdateSupplierUseCase,
    ChangeSupplierStatusUseCase,
  ],
  exports: [SUPPLIER_REPOSITORY, GetSupplierUseCase],
})
export class SuppliersModule {}
