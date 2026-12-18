-- Planes comerciales de KONTI y overrides de módulos por negocio.

CREATE TABLE "plans" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(400),
    "modules" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "plans_code_key" ON "plans"("code");

ALTER TABLE "businesses"
    ADD COLUMN "plan_id" UUID;

CREATE INDEX "businesses_plan_id_idx" ON "businesses"("plan_id");

ALTER TABLE "businesses"
    ADD CONSTRAINT "businesses_plan_id_fkey"
    FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "business_module_overrides" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "business_id" UUID NOT NULL,
    "module_code" VARCHAR(60) NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "reason" VARCHAR(300),
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_module_overrides_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "business_module_overrides_business_id_module_code_key"
    ON "business_module_overrides"("business_id", "module_code");

CREATE INDEX "business_module_overrides_business_id_idx"
    ON "business_module_overrides"("business_id");

ALTER TABLE "business_module_overrides"
    ADD CONSTRAINT "business_module_overrides_business_id_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Seed inicial de planes KONTI (KONTI Gestión).
INSERT INTO "plans" ("code", "name", "description", "modules", "is_active", "is_default", "sort_order")
VALUES
    (
        'BASIC',
        'KONTI Gestión Básico',
        'Operación esencial de taller: clientes, vehículos, catálogo de servicios, órdenes y mantenimiento.',
        ARRAY['customers', 'vehicles', 'service_catalog', 'orders', 'users_roles', 'maintenance'],
        true,
        true,
        1
    ),
    (
        'PRO',
        'KONTI Gestión Profesional',
        'Operación completa con gestión de flotas, inventario, proveedores y ventas directas.',
        ARRAY['customers', 'vehicles', 'service_catalog', 'orders', 'users_roles', 'maintenance', 'fleets', 'inventory', 'suppliers', 'sales'],
        true,
        false,
        2
    ),
    (
        'ENTERPRISE',
        'KONTI Gestión Enterprise',
        'Suite completa de KONTI Gestión incluyendo fidelización de clientes y marca blanca.',
        ARRAY['customers', 'vehicles', 'service_catalog', 'orders', 'users_roles', 'maintenance', 'fleets', 'inventory', 'suppliers', 'sales', 'loyalty', 'branding'],
        true,
        false,
        3
    )
ON CONFLICT ("code") DO UPDATE
SET "name" = EXCLUDED."name",
    "description" = EXCLUDED."description",
    "modules" = EXCLUDED."modules",
    "is_active" = EXCLUDED."is_active",
    "is_default" = EXCLUDED."is_default",
    "sort_order" = EXCLUDED."sort_order",
    "updated_at" = CURRENT_TIMESTAMP;

-- Backfill: negocios existentes reciben ENTERPRISE para preservar todos sus módulos actuales.
UPDATE "businesses"
SET "plan_id" = (SELECT "id" FROM "plans" WHERE "code" = 'ENTERPRISE' LIMIT 1)
WHERE "plan_id" IS NULL;
