CREATE TABLE "friendships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requester_user_id" uuid NOT NULL,
	"addressee_user_id" uuid NOT NULL,
	"status_code" varchar(30) NOT NULL,
	"addressee_seen_at" timestamp (3) with time zone,
	"accepted_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friendships_distinct_users" CHECK ("friendships"."requester_user_id" <> "friendships"."addressee_user_id"),
	CONSTRAINT "friendships_status_allowed" CHECK ("friendships"."status_code" IN ('PENDING', 'ACCEPTED')),
	CONSTRAINT "friendships_acceptance_consistent" CHECK (("friendships"."status_code" = 'ACCEPTED') = ("friendships"."accepted_at" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_requester_user_id_users_id_fk" FOREIGN KEY ("requester_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_addressee_user_id_users_id_fk" FOREIGN KEY ("addressee_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "friendships_user_pair_unique" ON "friendships" USING btree (LEAST("requester_user_id", "addressee_user_id"),GREATEST("requester_user_id", "addressee_user_id"));--> statement-breakpoint
CREATE INDEX "friendships_requester_status_idx" ON "friendships" USING btree ("requester_user_id","status_code");--> statement-breakpoint
CREATE INDEX "friendships_addressee_status_idx" ON "friendships" USING btree ("addressee_user_id","status_code");