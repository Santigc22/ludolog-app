CREATE TABLE "user_game_ratings" (
	"user_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"rating" numeric(3, 1) NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_game_ratings_user_id_game_id_pk" PRIMARY KEY("user_id","game_id"),
	CONSTRAINT "user_game_ratings_value_valid" CHECK ("user_game_ratings"."rating" >= 1 AND "user_game_ratings"."rating" <= 10)
);
--> statement-breakpoint
ALTER TABLE "user_game_ratings" ADD CONSTRAINT "user_game_ratings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_game_ratings" ADD CONSTRAINT "user_game_ratings_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_game_ratings_game_id_idx" ON "user_game_ratings" USING btree ("game_id");