-- Diseño de tarjeta: borrador vs versión publicada y colores de sello propios.
--
-- Antes `label_color` era a la vez el color del sello y el de las etiquetas
-- de Apple, y `foreground_color` el del check y el de los valores de Apple.
-- Ahora el sello tiene sus propios colores y foreground/label quedan solo
-- como colores de texto del pase.
--
-- `published_snapshot` es lo que leen Wallet y el hero público; las columnas
-- sueltas son el borrador. El relleno publica el estado actual para que
-- ningún pase emitido cambie al aplicar la migración.

ALTER TABLE "loyalty_program_pass_designs"
  ADD COLUMN "stamp_color" VARCHAR(9),
  ADD COLUMN "stamp_pending_color" VARCHAR(9),
  ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "published_revision" INTEGER,
  ADD COLUMN "published_snapshot" JSONB,
  ADD COLUMN "published_at" TIMESTAMPTZ(6);

UPDATE "loyalty_program_pass_designs"
SET "stamp_icon" = CASE "stamp_icon"
    WHEN 'oil_drop' THEN 'drop'
    ELSE 'circle'
  END;

ALTER TABLE "loyalty_program_pass_designs"
  ALTER COLUMN "stamp_icon" SET DEFAULT 'circle',
  ALTER COLUMN "label_color" SET DEFAULT '#FFFFFF';

UPDATE "loyalty_program_pass_designs"
SET
  "stamp_color" = "label_color",
  "label_color" = "foreground_color";

UPDATE "loyalty_program_pass_designs"
SET
  "published_revision" = "revision",
  "published_at" = NOW(),
  "published_snapshot" = jsonb_build_object(
    'backgroundColor', "background_color",
    'foregroundColor', "foreground_color",
    'labelColor', "label_color",
    'stampColor', "stamp_color",
    'stampPendingColor', "stamp_pending_color",
    'stampIcon', "stamp_icon",
    'logoUrl', "logo_url",
    'stripUrl', "strip_url",
    'headerText', "header_text",
    'secondaryText', "secondary_text",
    'organizationName', "organization_name"
  );

ALTER TABLE "loyalty_program_pass_designs"
  ADD CONSTRAINT "loyalty_pass_designs_revision_positive" CHECK ("revision" >= 1),
  ADD CONSTRAINT "loyalty_pass_designs_published_revision_le_revision"
    CHECK ("published_revision" IS NULL OR "published_revision" <= "revision");
