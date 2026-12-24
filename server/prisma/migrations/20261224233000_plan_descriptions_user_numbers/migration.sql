-- The owner lowered the user limits of two plans on License Tiers (2026-12-24), and asked for
-- their descriptions, which pharmacies read above the limits, to say the same. Only a
-- description that still has the old words is changed: anything typed there since stays.
UPDATE "license_tier_configs"
SET "description" = 'Enhanced features for growing pharmacies - 1 branch, up to 2 users', "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'STANDARD' AND "maxUsers" = 2
  AND "description" = 'Enhanced features for growing pharmacies - 1 branch, up to 3 users';

UPDATE "license_tier_configs"
SET "description" = 'Advanced features for established pharmacies - 3 branches, up to 5 users', "updatedAt" = CURRENT_TIMESTAMP
WHERE "code" = 'PROFESSIONAL' AND "maxUsers" = 5
  AND "description" = 'Advanced features for established pharmacies - 3 branches, up to 10 users';
