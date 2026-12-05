import { IsIn, IsOptional, IsUUID } from 'class-validator';

export class ListMaintenanceSchedulesQueryDto {
  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @IsOptional()
  @IsIn(['SCHEDULED', 'UPCOMING', 'OVERDUE', 'DONE', 'CANCELLED'])
  status?: 'SCHEDULED' | 'UPCOMING' | 'OVERDUE' | 'DONE' | 'CANCELLED';
}
