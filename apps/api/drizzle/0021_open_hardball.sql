CREATE TABLE "match_participant_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"match_id" uuid NOT NULL,
	"match_participant_id" uuid NOT NULL,
	"invited_user_id" uuid NOT NULL,
	"invited_by_user_id" uuid NOT NULL,
	"status_code" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"responded_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "match_participant_invitations_match_participant_id_unique" UNIQUE("match_participant_id"),
	CONSTRAINT "match_participant_invitations_match_user_unique" UNIQUE("match_id","invited_user_id"),
	CONSTRAINT "match_participant_invitations_distinct_users" CHECK ("match_participant_invitations"."invited_user_id" <> "match_participant_invitations"."invited_by_user_id"),
	CONSTRAINT "match_participant_invitations_status_allowed" CHECK ("match_participant_invitations"."status_code" IN ('PENDING', 'ACCEPTED', 'DECLINED')),
	CONSTRAINT "match_participant_invitations_response_consistent" CHECK (("match_participant_invitations"."status_code" = 'PENDING') = ("match_participant_invitations"."responded_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "match_participant_invitations" ADD CONSTRAINT "match_participant_invitations_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_participant_invitations" ADD CONSTRAINT "match_participant_invitations_match_participant_id_match_participants_id_fk" FOREIGN KEY ("match_participant_id") REFERENCES "public"."match_participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_participant_invitations" ADD CONSTRAINT "match_participant_invitations_invited_user_id_users_id_fk" FOREIGN KEY ("invited_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "match_participant_invitations" ADD CONSTRAINT "match_participant_invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "match_participant_invitations_invited_status_idx" ON "match_participant_invitations" USING btree ("invited_user_id","status_code");