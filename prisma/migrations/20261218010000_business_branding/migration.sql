-- Marca blanca por negocio (contrato 27) + permiso settings.branding para ADMIN.
CREATE TABLE "business_brandings" (
    "business_id" UUID NOT NULL,
    "display_name" VARCHAR(60),
    "primary_color" VARCHAR(7) NOT NULL,
    "accent_color" VARCHAR(7) NOT NULL,
    "logo_url" VARCHAR(500),
    "symbol_url" VARCHAR(500),
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "business_brandings_pkey" PRIMARY KEY ("business_id"),
    CONSTRAINT "business_brandings_primary_color_hex" CHECK ("primary_color" ~ '^#[0-9A-F]{6}$'),
    CONSTRAINT "business_brandings_accent_color_hex" CHECK ("accent_color" ~ '^#[0-9A-F]{6}$')
);

ALTER TABLE "business_brandings"
  ADD CONSTRAINT "business_brandings_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "permissions" ("id", "code", "description", "module")
VALUES (gen_random_uuid(), 'settings.branding', 'Configurar marca (logo y colores)', 'settings')
ON CONFLICT ("code") DO UPDATE
SET "description" = EXCLUDED."description",
    "module" = EXCLUDED."module";

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."business_id" IS NOT NULL
  AND r."code" = 'ADMIN'
  AND p."code" = 'settings.branding'
ON CONFLICT DO NOTHING;
