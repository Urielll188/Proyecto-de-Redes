-- 002 — Convierte cada usuario existente en dueño de su propio negocio.
-- Ejecutar DESPUÉS de 001_nucleo_multinegocio.sql. Es idempotente: se puede correr dos veces.
-- No borra nada: User.planType / creditsBalance / stripeCustomerId se conservan (quedan obsoletos).

BEGIN;

-- 1. Un negocio por usuario que todavía no pertenece a ninguno.
INSERT INTO "Business" (
  "id", "name", "slug", "nicheKey", "kind", "serviceAreas", "enabledModules", "settings",
  "planType", "creditsBalance", "stripeCustomerId", "subscriptionExpiresAt",
  "timezone", "currency", "createdAt", "updatedAt"
)
SELECT
  u."id",                                    -- mismo id que el usuario: Stripe ya usa este valor como businessId
  COALESCE(NULLIF(u."name", ''), split_part(u."email", '@', 1)),
  'negocio-' || substr(md5(u."id"), 1, 10),
  'general',
  'MIXED',
  ARRAY[]::text[],
  ARRAY['marketing']::text[],
  '{}'::jsonb,
  u."planType", u."creditsBalance", u."stripeCustomerId", u."subscriptionExpiresAt",
  'America/Mexico_City', 'MXN', now(), now()
FROM "User" u
WHERE NOT EXISTS (SELECT 1 FROM "BusinessMember" m WHERE m."userId" = u."id")
ON CONFLICT ("id") DO NOTHING;

-- 2. El usuario queda como OWNER.
INSERT INTO "BusinessMember" ("id", "businessId", "userId", "role", "createdAt")
SELECT gen_random_uuid()::text, u."id", u."id", 'OWNER', now()
FROM "User" u
JOIN "Business" b ON b."id" = u."id"
ON CONFLICT ("businessId", "userId") DO NOTHING;

-- 3. Los registros existentes pasan al negocio de su usuario.
UPDATE "CreditTransaction" t SET "businessId" = t."userId" WHERE t."businessId" IS NULL AND EXISTS (SELECT 1 FROM "Business" b WHERE b."id" = t."userId");
UPDATE "Post"              t SET "businessId" = t."userId" WHERE t."businessId" IS NULL AND EXISTS (SELECT 1 FROM "Business" b WHERE b."id" = t."userId");
UPDATE "ConnectedAccount"  t SET "businessId" = t."userId" WHERE t."businessId" IS NULL AND EXISTS (SELECT 1 FROM "Business" b WHERE b."id" = t."userId");
UPDATE "ContentVault"      t SET "businessId" = t."userId" WHERE t."businessId" IS NULL AND EXISTS (SELECT 1 FROM "Business" b WHERE b."id" = t."userId");
UPDATE "SocialAccount"     t SET "businessId" = t."userId" WHERE t."businessId" IS NULL AND EXISTS (SELECT 1 FROM "Business" b WHERE b."id" = t."userId");
UPDATE "Publication"       t SET "businessId" = t."userId" WHERE t."businessId" IS NULL AND EXISTS (SELECT 1 FROM "Business" b WHERE b."id" = t."userId");

COMMIT;
