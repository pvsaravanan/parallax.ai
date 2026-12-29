CREATE TABLE "battle_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"model_a_id" integer NOT NULL,
	"model_b_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"category" text,
	"status" text DEFAULT 'active',
	"turn_count" integer DEFAULT 0,
	"a_turns" integer DEFAULT 0 NOT NULL,
	"b_turns" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now(),
	"last_response_at" timestamp with time zone,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "elo_history" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "elo_history_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"model_id" integer NOT NULL,
	"elo_score" real NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "models" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"version" text NOT NULL,
	"family" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"elo_score" real DEFAULT 1000,
	"vote_count" integer DEFAULT 0,
	"created_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "models_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "votes" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "votes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"session_id" uuid NOT NULL,
	"model_a_id" integer NOT NULL,
	"model_b_id" integer NOT NULL,
	"winner" text NOT NULL,
	"category" text,
	"user_id" text,
	"created_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "votes_session_id_unique" UNIQUE("session_id"),
	CONSTRAINT "votes_winner_check" CHECK ("votes"."winner" IN ('A', 'B', 'TIE', 'BOTH_BAD'))
);
--> statement-breakpoint
CREATE INDEX "battle_sessions_user_time_idx" ON "battle_sessions" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "elo_history_model_time_idx" ON "elo_history" USING btree ("model_id","recorded_at");--> statement-breakpoint
CREATE INDEX "votes_created_idx" ON "votes" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "votes_user_time_idx" ON "votes" USING btree ("user_id","created_at");