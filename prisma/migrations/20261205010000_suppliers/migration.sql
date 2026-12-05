-- Proveedores (catálogo) + FK opcional en purchase_receipts.

CREATE TABLE "suppliers" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "normalized_name" VARCHAR(180) NOT NULL,
    "nit" VARCHAR(30),
    "contact_name" VARCHAR(180),
    "phone" VARCHAR(40),
    "email" VARCHAR(180),
    "address" VARCHAR(240),
    "notes" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "suppliers_business_id_id_key" ON "suppliers"("business_id", "id");
CREATE UNIQUE INDEX "suppliers_business_id_normalized_name_key" ON "suppliers"("business_id", "normalized_name");
CREATE INDEX "suppliers_business_id_is_active_idx" ON "suppliers"("business_id", "is_active");

CREATE UNIQUE INDEX "suppliers_business_nit_unique"
  ON "suppliers"("business_id", "nit")
  WHERE "nit" IS NOT NULL AND btrim("nit") <> '';

ALTER TABLE "suppliers"
  ADD CONSTRAINT "suppliers_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "purchase_receipts"
  ADD COLUMN "supplier_id" UUID;

CREATE INDEX "purchase_receipts_business_id_supplier_id_idx"
  ON "purchase_receipts"("business_id", "supplier_id");

ALTER TABLE "purchase_receipts"
  ADD CONSTRAINT "purchase_receipts_business_id_supplier_id_fkey"
  FOREIGN KEY ("business_id", "supplier_id") REFERENCES "suppliers"("business_id", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
