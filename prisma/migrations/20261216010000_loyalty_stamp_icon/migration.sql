-- Icono del sello en la tarjeta de fidelización (marca blanca por programa).
ALTER TABLE "loyalty_program_pass_designs"
  ADD COLUMN "stamp_icon" VARCHAR(20) NOT NULL DEFAULT 'check';
