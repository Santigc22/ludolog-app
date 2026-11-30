UPDATE "matches"
SET "visibility_code" = 'PRIVATE', "updated_at" = clock_timestamp()
WHERE "visibility_code" = 'PUBLIC'
  AND "status_code" <> 'COMPLETED';
--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_public_only_when_completed" CHECK ("matches"."visibility_code" = 'PRIVATE' OR "matches"."status_code" = 'COMPLETED');
