CREATE TABLE "collection_member_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection_id" uuid NOT NULL,
	"invited_user_id" uuid NOT NULL,
	"invited_by_user_id" uuid NOT NULL,
	"role_code" varchar(30) NOT NULL,
	"status_code" varchar(30) DEFAULT 'PENDING' NOT NULL,
	"responded_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_member_invitations_distinct_users" CHECK ("collection_member_invitations"."invited_user_id" <> "collection_member_invitations"."invited_by_user_id"),
	CONSTRAINT "collection_member_invitations_role_allowed" CHECK ("collection_member_invitations"."role_code" IN ('MANAGER', 'VIEWER')),
	CONSTRAINT "collection_member_invitations_status_allowed" CHECK ("collection_member_invitations"."status_code" IN ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED')),
	CONSTRAINT "collection_member_invitations_response_consistent" CHECK (("collection_member_invitations"."status_code" = 'PENDING') = ("collection_member_invitations"."responded_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "collection_member_invitations" ADD CONSTRAINT "collection_member_invitations_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_member_invitations" ADD CONSTRAINT "collection_member_invitations_invited_user_id_users_id_fk" FOREIGN KEY ("invited_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_member_invitations" ADD CONSTRAINT "collection_member_invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_member_invitations" ADD CONSTRAINT "collection_member_invitations_role_code_collection_roles_code_fk" FOREIGN KEY ("role_code") REFERENCES "public"."collection_roles"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "collection_member_invitations_one_pending_unique" ON "collection_member_invitations" USING btree ("collection_id","invited_user_id") WHERE "collection_member_invitations"."status_code" = 'PENDING';--> statement-breakpoint
CREATE INDEX "collection_member_invitations_invited_status_idx" ON "collection_member_invitations" USING btree ("invited_user_id","status_code");