-- Programaciones de mantenimiento (contrato 11). Nacen al completar órdenes.

CREATE TYPE "MaintenanceScheduleStatus" AS ENUM ('SCHEDULED', 'UPCOMING', 'OVERDUE', 'DONE', 'CANCELLED');

CREATE TABLE "maintenance_schedules" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "service_type_id" UUID NOT NULL,
    "service_type_code" VARCHAR(60) NOT NULL,
    "rule_type" "MaintenanceRuleType" NOT NULL,
    "every_km" INTEGER,
    "every_months" INTEGER,
    "next_due_mileage" INTEGER,
    "next_due_date" DATE,
    "last_service_mileage" INTEGER,
    "last_service_date" DATE,
    "status" "MaintenanceScheduleStatus" NOT NULL DEFAULT 'SCHEDULED',
    "source_order_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "maintenance_schedules_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "maintenance_schedules_business_id_id_key"
  ON "maintenance_schedules"("business_id", "id");

CREATE UNIQUE INDEX "maintenance_schedules_business_id_vehicle_id_service_type_code_key"
  ON "maintenance_schedules"("business_id", "vehicle_id", "service_type_code");

CREATE INDEX "maintenance_schedules_business_id_status_idx"
  ON "maintenance_schedules"("business_id", "status");

CREATE INDEX "maintenance_schedules_business_id_vehicle_id_idx"
  ON "maintenance_schedules"("business_id", "vehicle_id");

ALTER TABLE "maintenance_schedules"
  ADD CONSTRAINT "maintenance_schedules_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "maintenance_schedules"
  ADD CONSTRAINT "maintenance_schedules_business_id_vehicle_id_fkey"
  FOREIGN KEY ("business_id", "vehicle_id") REFERENCES "vehicles"("business_id", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "maintenance_schedules"
  ADD CONSTRAINT "maintenance_schedules_business_id_service_type_id_fkey"
  FOREIGN KEY ("business_id", "service_type_id") REFERENCES "service_types"("business_id", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
