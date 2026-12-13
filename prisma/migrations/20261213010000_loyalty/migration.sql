-- CreateEnum
CREATE TYPE "LoyaltyProgramStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED');
CREATE TYPE "LoyaltyEnrollmentStatus" AS ENUM ('ACTIVE', 'CANCELLED');
CREATE TYPE "LoyaltyCardStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');
CREATE TYPE "LoyaltyVisitStatus" AS ENUM ('ACTIVE', 'VOIDED');
CREATE TYPE "LoyaltyRewardStatus" AS ENUM ('AVAILABLE', 'REDEEMED', 'EXPIRED', 'CANCELLED');
CREATE TYPE "WalletProvider" AS ENUM ('APPLE', 'GOOGLE');
CREATE TYPE "WalletPassSyncStatus" AS ENUM ('PENDING', 'SYNCED', 'FAILED');

-- CreateTable
CREATE TABLE "loyalty_programs" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "visits_required" INTEGER NOT NULL,
    "status" "LoyaltyProgramStatus" NOT NULL DEFAULT 'DRAFT',
    "repeatable" BOOLEAN NOT NULL DEFAULT true,
    "starts_at" TIMESTAMPTZ(6),
    "ends_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,
    "updated_by" UUID,
    CONSTRAINT "loyalty_programs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "loyalty_program_pass_designs" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "background_color" VARCHAR(9) NOT NULL DEFAULT '#0F5B5B',
    "foreground_color" VARCHAR(9) NOT NULL DEFAULT '#FFFFFF',
    "label_color" VARCHAR(9) NOT NULL DEFAULT '#19C3B1',
    "logo_url" VARCHAR(500),
    "strip_url" VARCHAR(500),
    "header_text" VARCHAR(60),
    "secondary_text" VARCHAR(120),
    "organization_name" VARCHAR(60),
    "reward_description_template" VARCHAR(180),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "loyalty_program_pass_designs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "loyalty_reward_definitions" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "loyalty_reward_definitions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "loyalty_enrollments" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "status" "LoyaltyEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "enrolled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enrolled_by_user_id" UUID NOT NULL,
    "source" VARCHAR(40),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "loyalty_enrollments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "loyalty_cards" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "status" "LoyaltyCardStatus" NOT NULL DEFAULT 'ACTIVE',
    "current_cycle" INTEGER NOT NULL DEFAULT 1,
    "visits_in_cycle" INTEGER NOT NULL DEFAULT 0,
    "total_visits" INTEGER NOT NULL DEFAULT 0,
    "last_visit_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "loyalty_cards_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "loyalty_visits" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "cycle" INTEGER NOT NULL,
    "visit_number" INTEGER NOT NULL,
    "status" "LoyaltyVisitStatus" NOT NULL DEFAULT 'ACTIVE',
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recorded_by_user_id" UUID NOT NULL,
    "source" VARCHAR(40),
    "idempotency_key" VARCHAR(120) NOT NULL,
    "voided_at" TIMESTAMPTZ(6),
    "voided_by_user_id" UUID,
    "void_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "loyalty_visits_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "loyalty_rewards" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "reward_definition_id" UUID NOT NULL,
    "cycle" INTEGER NOT NULL,
    "status" "LoyaltyRewardStatus" NOT NULL DEFAULT 'AVAILABLE',
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "redeemed_at" TIMESTAMPTZ(6),
    "redeemed_by_user_id" UUID,
    "redeem_notes" VARCHAR(500),
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "loyalty_rewards_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "wallet_passes" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "card_id" UUID NOT NULL,
    "provider" "WalletProvider" NOT NULL,
    "serial_number" VARCHAR(120) NOT NULL,
    "authentication_token_hash" VARCHAR(128) NOT NULL,
    "external_object_id" VARCHAR(180),
    "install_url" VARCHAR(1000),
    "sync_status" "WalletPassSyncStatus" NOT NULL DEFAULT 'PENDING',
    "sync_error" VARCHAR(500),
    "pass_version" INTEGER NOT NULL DEFAULT 1,
    "last_synced_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "wallet_passes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "wallet_devices" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "device_library_identifier" VARCHAR(180) NOT NULL,
    "push_token_encrypted" VARCHAR(500) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "wallet_devices_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "wallet_registrations" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "pass_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "wallet_registrations_pkey" PRIMARY KEY ("id")
);

-- Uniques H-07 + business rules
CREATE UNIQUE INDEX "loyalty_programs_business_id_id_key" ON "loyalty_programs"("business_id", "id");
CREATE INDEX "loyalty_programs_business_id_status_idx" ON "loyalty_programs"("business_id", "status");

CREATE UNIQUE INDEX "loyalty_program_pass_designs_business_id_id_key" ON "loyalty_program_pass_designs"("business_id", "id");
CREATE UNIQUE INDEX "loyalty_program_pass_designs_business_id_program_id_key" ON "loyalty_program_pass_designs"("business_id", "program_id");

CREATE UNIQUE INDEX "loyalty_reward_definitions_business_id_id_key" ON "loyalty_reward_definitions"("business_id", "id");
CREATE INDEX "loyalty_reward_definitions_business_id_program_id_idx" ON "loyalty_reward_definitions"("business_id", "program_id");

CREATE UNIQUE INDEX "loyalty_enrollments_business_id_id_key" ON "loyalty_enrollments"("business_id", "id");
CREATE UNIQUE INDEX "loyalty_enrollments_business_id_program_id_customer_id_key" ON "loyalty_enrollments"("business_id", "program_id", "customer_id");
CREATE INDEX "loyalty_enrollments_business_id_customer_id_idx" ON "loyalty_enrollments"("business_id", "customer_id");

CREATE UNIQUE INDEX "loyalty_cards_business_id_id_key" ON "loyalty_cards"("business_id", "id");
CREATE UNIQUE INDEX "loyalty_cards_business_id_enrollment_id_key" ON "loyalty_cards"("business_id", "enrollment_id");
CREATE INDEX "loyalty_cards_business_id_program_id_idx" ON "loyalty_cards"("business_id", "program_id");
CREATE INDEX "loyalty_cards_business_id_customer_id_idx" ON "loyalty_cards"("business_id", "customer_id");

CREATE UNIQUE INDEX "loyalty_visits_business_id_id_key" ON "loyalty_visits"("business_id", "id");
CREATE UNIQUE INDEX "loyalty_visits_business_id_idempotency_key_key" ON "loyalty_visits"("business_id", "idempotency_key");
CREATE UNIQUE INDEX "loyalty_visits_business_id_card_id_cycle_visit_number_key" ON "loyalty_visits"("business_id", "card_id", "cycle", "visit_number");
CREATE INDEX "loyalty_visits_business_id_card_id_status_idx" ON "loyalty_visits"("business_id", "card_id", "status");

CREATE UNIQUE INDEX "loyalty_rewards_business_id_id_key" ON "loyalty_rewards"("business_id", "id");
CREATE UNIQUE INDEX "loyalty_rewards_business_id_card_id_cycle_key" ON "loyalty_rewards"("business_id", "card_id", "cycle");
CREATE INDEX "loyalty_rewards_business_id_card_id_status_idx" ON "loyalty_rewards"("business_id", "card_id", "status");

CREATE UNIQUE INDEX "wallet_passes_business_id_id_key" ON "wallet_passes"("business_id", "id");
CREATE UNIQUE INDEX "wallet_passes_business_id_provider_serial_number_key" ON "wallet_passes"("business_id", "provider", "serial_number");
CREATE INDEX "wallet_passes_business_id_card_id_idx" ON "wallet_passes"("business_id", "card_id");

CREATE UNIQUE INDEX "wallet_devices_business_id_id_key" ON "wallet_devices"("business_id", "id");
CREATE UNIQUE INDEX "wallet_devices_business_id_device_library_identifier_key" ON "wallet_devices"("business_id", "device_library_identifier");

CREATE UNIQUE INDEX "wallet_registrations_business_id_id_key" ON "wallet_registrations"("business_id", "id");
CREATE UNIQUE INDEX "wallet_registrations_business_id_pass_id_device_id_key" ON "wallet_registrations"("business_id", "pass_id", "device_id");

-- FKs
ALTER TABLE "loyalty_programs"
  ADD CONSTRAINT "loyalty_programs_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "loyalty_program_pass_designs"
  ADD CONSTRAINT "loyalty_program_pass_designs_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_program_pass_designs"
  ADD CONSTRAINT "loyalty_program_pass_designs_business_program_fkey"
  FOREIGN KEY ("business_id", "program_id") REFERENCES "loyalty_programs"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "loyalty_reward_definitions"
  ADD CONSTRAINT "loyalty_reward_definitions_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_reward_definitions"
  ADD CONSTRAINT "loyalty_reward_definitions_business_program_fkey"
  FOREIGN KEY ("business_id", "program_id") REFERENCES "loyalty_programs"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "loyalty_enrollments"
  ADD CONSTRAINT "loyalty_enrollments_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_enrollments"
  ADD CONSTRAINT "loyalty_enrollments_business_program_fkey"
  FOREIGN KEY ("business_id", "program_id") REFERENCES "loyalty_programs"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_enrollments"
  ADD CONSTRAINT "loyalty_enrollments_business_customer_fkey"
  FOREIGN KEY ("business_id", "customer_id") REFERENCES "customers"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "loyalty_cards"
  ADD CONSTRAINT "loyalty_cards_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_cards"
  ADD CONSTRAINT "loyalty_cards_business_enrollment_fkey"
  FOREIGN KEY ("business_id", "enrollment_id") REFERENCES "loyalty_enrollments"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "loyalty_visits"
  ADD CONSTRAINT "loyalty_visits_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_visits"
  ADD CONSTRAINT "loyalty_visits_business_card_fkey"
  FOREIGN KEY ("business_id", "card_id") REFERENCES "loyalty_cards"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "loyalty_rewards"
  ADD CONSTRAINT "loyalty_rewards_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_rewards"
  ADD CONSTRAINT "loyalty_rewards_business_card_fkey"
  FOREIGN KEY ("business_id", "card_id") REFERENCES "loyalty_cards"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loyalty_rewards"
  ADD CONSTRAINT "loyalty_rewards_business_definition_fkey"
  FOREIGN KEY ("business_id", "reward_definition_id") REFERENCES "loyalty_reward_definitions"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "wallet_passes"
  ADD CONSTRAINT "wallet_passes_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "wallet_passes"
  ADD CONSTRAINT "wallet_passes_business_card_fkey"
  FOREIGN KEY ("business_id", "card_id") REFERENCES "loyalty_cards"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "wallet_devices"
  ADD CONSTRAINT "wallet_devices_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "wallet_registrations"
  ADD CONSTRAINT "wallet_registrations_business_id_fkey"
  FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "wallet_registrations"
  ADD CONSTRAINT "wallet_registrations_business_pass_fkey"
  FOREIGN KEY ("business_id", "pass_id") REFERENCES "wallet_passes"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "wallet_registrations"
  ADD CONSTRAINT "wallet_registrations_business_device_fkey"
  FOREIGN KEY ("business_id", "device_id") REFERENCES "wallet_devices"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Checks
ALTER TABLE "loyalty_programs" ADD CONSTRAINT "loyalty_programs_visits_required_check" CHECK ("visits_required" >= 1);
ALTER TABLE "loyalty_cards" ADD CONSTRAINT "loyalty_cards_current_cycle_check" CHECK ("current_cycle" >= 1);
ALTER TABLE "loyalty_cards" ADD CONSTRAINT "loyalty_cards_visits_in_cycle_check" CHECK ("visits_in_cycle" >= 0);
ALTER TABLE "loyalty_cards" ADD CONSTRAINT "loyalty_cards_total_visits_check" CHECK ("total_visits" >= 0);
ALTER TABLE "loyalty_visits" ADD CONSTRAINT "loyalty_visits_cycle_check" CHECK ("cycle" >= 1);
ALTER TABLE "loyalty_visits" ADD CONSTRAINT "loyalty_visits_visit_number_check" CHECK ("visit_number" >= 1);
