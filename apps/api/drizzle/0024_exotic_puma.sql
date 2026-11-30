CREATE TABLE "match_user_preferences" (
	"match_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"visibility_code" varchar(30) DEFAULT 'PRIVATE' NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_user_preferences_match_id_user_id_pk" PRIMARY KEY("match_id","user_id"),
	CONSTRAINT "match_user_preferences_visibility_allowed" CHECK ("match_user_preferences"."visibility_code" IN ('PRIVATE', 'PUBLIC'))
);
--> statement-breakpoint
ALTER TABLE "matches" DROP CONSTRAINT "matches_visibility_allowed";--> statement-breakpoint
ALTER TABLE "matches" DROP CONSTRAINT "matches_public_only_when_completed";--> statement-breakpoint
ALTER TABLE "matches" DROP CONSTRAINT "matches_visibility_code_visibility_levels_code_fk";
--> statement-breakpoint
ALTER TABLE "match_user_preferences" ADD CONSTRAINT "match_user_preferences_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_user_preferences" ADD CONSTRAINT "match_user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_user_preferences" ADD CONSTRAINT "match_user_preferences_visibility_code_visibility_levels_code_fk" FOREIGN KEY ("visibility_code") REFERENCES "public"."visibility_levels"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "match_user_preferences_user_visibility_idx" ON "match_user_preferences" USING btree ("user_id","visibility_code");--> statement-breakpoint
INSERT INTO "match_user_preferences" (
	"match_id", "user_id", "visibility_code", "created_at", "updated_at"
)
SELECT "id", "created_by_user_id", "visibility_code", "created_at", "updated_at"
FROM "matches";
--> statement-breakpoint
INSERT INTO "match_user_preferences" ("match_id", "user_id", "visibility_code")
SELECT "match_id", "invited_user_id", 'PRIVATE'
FROM "match_participant_invitations"
WHERE "status_code" = 'ACCEPTED'
ON CONFLICT ("match_id", "user_id") DO NOTHING;
--> statement-breakpoint
ALTER TABLE "matches" DROP COLUMN "visibility_code";
--> statement-breakpoint
CREATE FUNCTION "enforce_completed_public_match_preference"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
	IF NEW."visibility_code" = 'PUBLIC' AND NOT EXISTS (
		SELECT 1 FROM "matches"
		WHERE "id" = NEW."match_id" AND "status_code" = 'COMPLETED'
	) THEN
		RAISE EXCEPTION 'Only completed matches can be shown on a profile.'
			USING ERRCODE = '23514',
			CONSTRAINT = 'match_user_preferences_public_completed';
	END IF;
	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "match_user_preferences_public_completed_trigger"
BEFORE INSERT OR UPDATE OF "match_id", "visibility_code"
ON "match_user_preferences"
FOR EACH ROW
EXECUTE FUNCTION "enforce_completed_public_match_preference"();
--> statement-breakpoint
CREATE FUNCTION "privatize_non_completed_match_preferences"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
	IF NEW."status_code" <> 'COMPLETED' THEN
		UPDATE "match_user_preferences"
		SET "visibility_code" = 'PRIVATE', "updated_at" = clock_timestamp()
		WHERE "match_id" = NEW."id" AND "visibility_code" <> 'PRIVATE';
	END IF;
	RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "matches_privatize_preferences_trigger"
AFTER UPDATE OF "status_code"
ON "matches"
FOR EACH ROW
WHEN (NEW."status_code" <> 'COMPLETED')
EXECUTE FUNCTION "privatize_non_completed_match_preferences"();
