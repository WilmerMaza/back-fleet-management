import { Module } from '@nestjs/common';
import { CreateRoleUseCase } from './application/create-role.use-case.js';
import { DeleteRoleUseCase } from './application/delete-role.use-case.js';
import { GetRoleUseCase } from './application/get-role.use-case.js';
import { ListRolesUseCase } from './application/list-roles.use-case.js';
import { UpdateRoleUseCase } from './application/update-role.use-case.js';
import { RolesController } from './presentation/roles.controller.js';

@Module({
  controllers: [RolesController],
  providers: [
    ListRolesUseCase,
    GetRoleUseCase,
    CreateRoleUseCase,
    UpdateRoleUseCase,
    DeleteRoleUseCase,
  ],
})
export class RolesModule {}
