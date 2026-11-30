CREATE TABLE "achievement_definitions" (
	"code" varchar(80) PRIMARY KEY NOT NULL,
	"category_code" varchar(30) NOT NULL,
	"metric_code" varchar(40) NOT NULL,
	"name" varchar(140) NOT NULL,
	"description" varchar(400) NOT NULL,
	"badge_key" varchar(100) NOT NULL,
	"threshold" integer NOT NULL,
	"sort_order" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "achievement_definitions_name_unique" UNIQUE("name"),
	CONSTRAINT "achievement_definitions_badge_key_unique" UNIQUE("badge_key"),
	CONSTRAINT "achievement_definitions_category_allowed" CHECK ("achievement_definitions"."category_code" IN ('COLLECTION', 'MATCHES', 'VICTORIES', 'SOCIAL')),
	CONSTRAINT "achievement_definitions_metric_allowed" CHECK ("achievement_definitions"."metric_code" IN ('OWNED_DISTINCT_GAMES', 'COMPLETED_MATCHES', 'WINS', 'ACCEPTED_FRIENDS')),
	CONSTRAINT "achievement_definitions_category_metric_consistent" CHECK (("achievement_definitions"."category_code" = 'COLLECTION' AND "achievement_definitions"."metric_code" = 'OWNED_DISTINCT_GAMES') OR ("achievement_definitions"."category_code" = 'MATCHES' AND "achievement_definitions"."metric_code" = 'COMPLETED_MATCHES') OR ("achievement_definitions"."category_code" = 'VICTORIES' AND "achievement_definitions"."metric_code" = 'WINS') OR ("achievement_definitions"."category_code" = 'SOCIAL' AND "achievement_definitions"."metric_code" = 'ACCEPTED_FRIENDS')),
	CONSTRAINT "achievement_definitions_threshold_positive" CHECK ("achievement_definitions"."threshold" > 0),
	CONSTRAINT "achievement_definitions_sort_order_positive" CHECK ("achievement_definitions"."sort_order" > 0)
);
--> statement-breakpoint
CREATE TABLE "user_achievements" (
	"user_id" uuid NOT NULL,
	"achievement_code" varchar(80) NOT NULL,
	"progress_at_unlock" integer NOT NULL,
	"unlocked_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_achievements_user_id_achievement_code_pk" PRIMARY KEY("user_id","achievement_code"),
	CONSTRAINT "user_achievements_progress_positive" CHECK ("user_achievements"."progress_at_unlock" > 0)
);
--> statement-breakpoint
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_achievement_code_achievement_definitions_code_fk" FOREIGN KEY ("achievement_code") REFERENCES "public"."achievement_definitions"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "achievement_definitions_category_sort_idx" ON "achievement_definitions" USING btree ("category_code","sort_order");--> statement-breakpoint
CREATE INDEX "user_achievements_code_unlocked_idx" ON "user_achievements" USING btree ("achievement_code","unlocked_at");--> statement-breakpoint
INSERT INTO "achievement_definitions" (
	"code", "category_code", "metric_code", "name", "description", "badge_key", "threshold", "sort_order"
) VALUES
	('COLLECTION_FIRST_PIECE', 'COLLECTION', 'OWNED_DISTINCT_GAMES', 'Primera pieza', 'Añadiste tu primer juego a una ludoteca.', 'collection-tier-01', 1, 1),
	('COLLECTION_GREAT_BEGINNING', 'COLLECTION', 'OWNED_DISTINCT_GAMES', 'El comienzo de algo grande', 'Ya tienes 10 juegos diferentes en tus ludotecas.', 'collection-tier-02', 10, 2),
	('COLLECTION_EXPANDING_SHELF', 'COLLECTION', 'OWNED_DISTINCT_GAMES', 'Estantería en expansión', 'Tu colección alcanzó los 50 juegos.', 'collection-tier-03', 50, 3),
	('COLLECTION_CENTURY_LIBRARY', 'COLLECTION', 'OWNED_DISTINCT_GAMES', 'Ludoteca centenaria', 'Reuniste 100 juegos diferentes.', 'collection-tier-04', 100, 4),
	('COLLECTION_TIRELESS_COLLECTOR', 'COLLECTION', 'OWNED_DISTINCT_GAMES', 'Coleccionista incansable', 'Tu ludoteca ya alberga 200 juegos.', 'collection-tier-05', 200, 5),
	('COLLECTION_THREE_HUNDRED_WORLDS', 'COLLECTION', 'OWNED_DISTINCT_GAMES', 'Guardián de trescientos mundos', 'Alcanzaste 300 universos sobre la mesa.', 'collection-tier-06', 300, 6),
	('COLLECTION_LEGENDARY_ARCHIVE', 'COLLECTION', 'OWNED_DISTINCT_GAMES', 'Archivo legendario', 'Catalogaste 400 juegos diferentes.', 'collection-tier-07', 400, 7),
	('COLLECTION_LIBRARY_MASTER', 'COLLECTION', 'OWNED_DISTINCT_GAMES', 'Maestro de la ludoteca', 'Tu colección llegó a los 500 juegos.', 'collection-tier-08', 500, 8),
	('MATCHES_LET_THE_GAME_BEGIN', 'MATCHES', 'COMPLETED_MATCHES', 'Que empiece la partida', 'Registraste tu primera partida completada.', 'matches-tier-01', 1, 1),
	('MATCHES_WARMING_UP', 'MATCHES', 'COMPLETED_MATCHES', 'Calentando motores', 'Completaste 10 partidas.', 'matches-tier-02', 10, 2),
	('MATCHES_TABLE_REGULAR', 'MATCHES', 'COMPLETED_MATCHES', 'Habitual de la mesa', 'Ya tienes 50 partidas en tu historial.', 'matches-tier-03', 50, 3),
	('MATCHES_HUNDRED_STORIES', 'MATCHES', 'COMPLETED_MATCHES', 'Cien historias en la mesa', 'Alcanzaste las 100 partidas completadas.', 'matches-tier-04', 100, 4),
	('MATCHES_ALWAYS_ONE_MORE', 'MATCHES', 'COMPLETED_MATCHES', 'Siempre hay tiempo para otra', 'Completaste 250 partidas.', 'matches-tier-05', 250, 5),
	('MATCHES_BOARD_VETERAN', 'MATCHES', 'COMPLETED_MATCHES', 'Veterano del tablero', 'Tu historial alcanzó 500 partidas.', 'matches-tier-06', 500, 6),
	('MATCHES_LUDIC_LEGEND', 'MATCHES', 'COMPLETED_MATCHES', 'Leyenda lúdica', 'Registraste 1.000 partidas completadas.', 'matches-tier-07', 1000, 7),
	('VICTORIES_FIRST_VICTORY', 'VICTORIES', 'WINS', 'Primera victoria', 'Conseguir la primera siempre se recuerda.', 'victories-tier-01', 1, 1),
	('VICTORIES_GOOD_STREAK', 'VICTORIES', 'WINS', 'Buena racha', 'Alcanzaste 10 victorias.', 'victories-tier-02', 10, 2),
	('VICTORIES_RESPECTABLE_RIVAL', 'VICTORIES', 'WINS', 'Rival respetable', 'Ya ganaste 50 partidas.', 'victories-tier-03', 50, 3),
	('VICTORIES_TABLE_CENTURION', 'VICTORIES', 'WINS', 'Centurión de la mesa', 'Alcanzaste las 100 victorias.', 'victories-tier-04', 100, 4),
	('VICTORIES_BOARD_DOMINION', 'VICTORIES', 'WINS', 'Dominio del tablero', 'Lograste 300 victorias.', 'victories-tier-05', 300, 5),
	('VICTORIES_I_RULE_HERE', 'VICTORIES', 'WINS', 'Acá mando yo', 'Acumulaste 600 victorias en LudoLog.', 'victories-tier-06', 600, 6),
	('SOCIAL_SHARED_TABLE', 'SOCIAL', 'ACCEPTED_FRIENDS', 'La mesa se comparte', 'Hiciste tu primera amistad en LudoLog.', 'social-tier-01', 1, 1),
	('SOCIAL_GAME_GROUP', 'SOCIAL', 'ACCEPTED_FRIENDS', 'Grupo de juego', 'Reuniste 5 amigos.', 'social-tier-02', 5, 2),
	('SOCIAL_ALWAYS_ROOM_FOR_ONE_MORE', 'SOCIAL', 'ACCEPTED_FRIENDS', 'Siempre hay sitio para uno más', 'Alcanzaste 25 amistades.', 'social-tier-03', 25, 3),
	('SOCIAL_REGULAR_HOST', 'SOCIAL', 'ACCEPTED_FRIENDS', 'Anfitrión habitual', 'Tu círculo llegó a 50 amigos.', 'social-tier-04', 50, 4),
	('SOCIAL_WHOLE_COMMUNITY', 'SOCIAL', 'ACCEPTED_FRIENDS', 'Una comunidad entera', 'Conectaste con 100 personas.', 'social-tier-05', 100, 5),
	('SOCIAL_FRIEND_OF_EVERYONE', 'SOCIAL', 'ACCEPTED_FRIENDS', 'Amigo de todos', 'Alcanzaste 200 amistades en LudoLog.', 'social-tier-06', 200, 6);
