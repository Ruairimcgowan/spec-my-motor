ALTER TABLE "alert_matches" ADD COLUMN "notified_price" integer;--> statement-breakpoint
ALTER TABLE "alert_matches" ADD COLUMN "previous_price" integer;--> statement-breakpoint
-- Cars someone has already been alerted about: use today's price as the starting point for drops.
UPDATE "alert_matches" m SET "notified_price" = l."price" FROM "listings" l
  WHERE l."id" = m."listing_id" AND m."notified_at" IS NOT NULL;--> statement-breakpoint
-- The mock decoder used to make up builds for cars it didn't know. Remove those (every mock build
-- on a car that isn't one of the seeded demo cars) so they are never shown as confirmed facts. The next feed
-- run fills the ordinary details back in from the dealer's own data.
CREATE TEMPORARY TABLE "invented_builds" AS SELECT v."id" FROM "vehicles" v
  WHERE v."decode_provider" = 'mock' AND NOT EXISTS (
    SELECT 1 FROM "listings" l WHERE l."vehicle_id" = v."id" AND l."source" = 'seed');--> statement-breakpoint
DELETE FROM "vehicle_options" WHERE "source" = 'build_sheet' AND "vehicle_id" IN (SELECT "id" FROM "invented_builds");--> statement-breakpoint
UPDATE "vehicles" SET "decoded_at" = NULL, "decode_provider" = NULL, "generation" = NULL,
  "body" = NULL, "trim" = NULL, "variant" = NULL, "engine" = NULL, "fuel" = NULL, "power_ps" = NULL,
  "transmission" = NULL, "drivetrain" = NULL, "model_year" = NULL, "first_registered" = NULL,
  "paint_code" = NULL, "paint_name" = NULL,
  "interior_code" = NULL, "interior_name" = NULL, "wheel_code" = NULL, "wheel_name" = NULL
  WHERE "id" IN (SELECT "id" FROM "invented_builds");--> statement-breakpoint
DELETE FROM "decode_cache" WHERE "provider" = 'mock';--> statement-breakpoint
DROP TABLE "invented_builds";
