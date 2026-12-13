-- Permisos de fidelización + asignación a roles operativos del taller.
INSERT INTO "permissions" ("id", "code", "description", "module", "created_at")
VALUES
  (gen_random_uuid(), 'loyalty.read', 'Ver fidelización', 'loyalty', NOW()),
  (gen_random_uuid(), 'loyalty.write', 'Administrar fidelización y visitas', 'loyalty', NOW()),
  (gen_random_uuid(), 'loyalty.redeem', 'Redimir recompensas de fidelización', 'loyalty', NOW()),
  (gen_random_uuid(), 'loyalty.void_visit', 'Anular visitas de fidelización', 'loyalty', NOW())
ON CONFLICT ("code") DO UPDATE
SET "description" = EXCLUDED."description",
    "module" = EXCLUDED."module";

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."business_id" IS NOT NULL
  AND r."code" IN ('ADMIN', 'OPERATOR', 'FLEET_MANAGER')
  AND p."code" IN ('loyalty.read', 'loyalty.write', 'loyalty.redeem', 'loyalty.void_visit')
ON CONFLICT DO NOTHING;
