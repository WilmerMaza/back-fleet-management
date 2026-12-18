-- Color independiente para la barra lateral (contrato 27).
ALTER TABLE "business_brandings"
  ADD COLUMN "sidebar_color" VARCHAR(7);

ALTER TABLE "business_brandings"
  ADD CONSTRAINT "business_brandings_sidebar_color_hex"
  CHECK ("sidebar_color" IS NULL OR "sidebar_color" ~ '^#[0-9A-F]{6}$');
