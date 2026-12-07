CREATE TYPE "public"."alert_frequency" AS ENUM('instant', 'daily');--> statement-breakpoint
CREATE TYPE "public"."feed_type" AS ENUM('csv', 'xml', 'json', 'manual');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('pending', 'running', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "public"."listing_source" AS ENUM('seed', 'dealer_feed', 'manual');--> statement-breakpoint
CREATE TYPE "public"."listing_status" AS ENUM('live', 'sold', 'removed');--> statement-breakpoint
CREATE TYPE "public"."option_category" AS ENUM('pack', 'paint', 'wheels', 'upholstery', 'trim', 'seats', 'comfort', 'tech', 'audio', 'safety', 'driver_assistance', 'lighting', 'exterior', 'performance', 'other');--> statement-breakpoint
CREATE TYPE "public"."option_source" AS ENUM('build_sheet', 'trim_standard', 'listing_text', 'photo_ai');--> statement-breakpoint
CREATE TABLE "ai_cache" (
	"cache_key" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"model" text NOT NULL,
	"output" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alert_matches" (
	"id" serial PRIMARY KEY NOT NULL,
	"saved_search_id" integer NOT NULL,
	"listing_id" integer NOT NULL,
	"score" smallint NOT NULL,
	"is_near_miss" boolean DEFAULT false NOT NULL,
	"missing_options" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"notified_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "api_usage" (
	"id" serial PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"kind" text NOT NULL,
	"ref" text,
	"cost_pence" integer DEFAULT 0 NOT NULL,
	"success" boolean NOT NULL,
	"error" text,
	"meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealers" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"town" text,
	"postcode" text,
	"lat" double precision,
	"lng" double precision,
	"website" text,
	"phone" text,
	"email" text,
	"feed_type" "feed_type" DEFAULT 'manual' NOT NULL,
	"feed_url" text,
	"feed_mapping" jsonb,
	"consent_given_at" timestamp with time zone,
	"consent_notes" text,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dealers_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "decode_cache" (
	"id" serial PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"lookup_key" text NOT NULL,
	"response" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_outbox" (
	"id" serial PRIMARY KEY NOT NULL,
	"to" text NOT NULL,
	"subject" text NOT NULL,
	"html" text NOT NULL,
	"text" text NOT NULL,
	"provider" text NOT NULL,
	"provider_message_id" text,
	"sent_at" timestamp with time zone,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"user_id" uuid,
	"path" text,
	"props" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"dealer_id" integer NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"stats" jsonb,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" "job_status" DEFAULT 'pending' NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" serial PRIMARY KEY NOT NULL,
	"dealer_id" integer NOT NULL,
	"vehicle_id" integer,
	"source" "listing_source" NOT NULL,
	"source_ref" text NOT NULL,
	"url" text,
	"price" integer NOT NULL,
	"mileage" integer,
	"vrm" text,
	"vin" text,
	"title" text NOT NULL,
	"description" text,
	"photo_urls" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" "listing_status" DEFAULT 'live' NOT NULL,
	"missed_runs" smallint DEFAULT 0 NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status_changed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "login_tokens" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"redirect_to" text,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "option_catalog" (
	"id" serial PRIMARY KEY NOT NULL,
	"make" text NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"category" "option_category" NOT NULL,
	"is_pack" boolean DEFAULT false NOT NULL,
	"pack_contents" text[] DEFAULT '{}'::text[] NOT NULL,
	"applies_to" text[] DEFAULT '{}'::text[] NOT NULL,
	"exclusive_group" text,
	"feature" text,
	"swatch_hex" text,
	"verified" boolean DEFAULT false NOT NULL,
	"source_note" text
);
--> statement-breakpoint
CREATE TABLE "saved_searches" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"natural_language_text" text,
	"spec" jsonb NOT NULL,
	"min_score" smallint DEFAULT 0 NOT NULL,
	"alert_channel" text DEFAULT 'email' NOT NULL,
	"alert_frequency" "alert_frequency" DEFAULT 'instant' NOT NULL,
	"include_near_misses" boolean DEFAULT true NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_digest_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trim_standard_options" (
	"make" text NOT NULL,
	"generation" text NOT NULL,
	"trim" text NOT NULL,
	"option_code" text NOT NULL,
	CONSTRAINT "trim_standard_options_make_generation_trim_option_code_pk" PRIMARY KEY("make","generation","trim","option_code")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "vehicle_options" (
	"vehicle_id" integer NOT NULL,
	"option_code" text NOT NULL,
	"source" "option_source" NOT NULL,
	"confidence" real NOT NULL,
	"evidence" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicle_options_vehicle_id_option_code_source_pk" PRIMARY KEY("vehicle_id","option_code","source")
);
--> statement-breakpoint
CREATE TABLE "vehicles" (
	"id" serial PRIMARY KEY NOT NULL,
	"vin" text,
	"vrm" text,
	"make" text NOT NULL,
	"model" text NOT NULL,
	"generation" text,
	"body" text,
	"trim" text,
	"variant" text,
	"engine" text,
	"fuel" text,
	"power_ps" integer,
	"transmission" text,
	"drivetrain" text,
	"model_year" smallint,
	"first_registered" date,
	"paint_code" text,
	"paint_name" text,
	"interior_code" text,
	"interior_name" text,
	"wheel_code" text,
	"wheel_name" text,
	"decoded_at" timestamp with time zone,
	"decode_provider" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vehicles_vin_unique" UNIQUE("vin"),
	CONSTRAINT "vehicles_vrm_unique" UNIQUE("vrm")
);
--> statement-breakpoint
ALTER TABLE "alert_matches" ADD CONSTRAINT "alert_matches_saved_search_id_saved_searches_id_fk" FOREIGN KEY ("saved_search_id") REFERENCES "public"."saved_searches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alert_matches" ADD CONSTRAINT "alert_matches_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_runs" ADD CONSTRAINT "feed_runs_dealer_id_dealers_id_fk" FOREIGN KEY ("dealer_id") REFERENCES "public"."dealers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_dealer_id_dealers_id_fk" FOREIGN KEY ("dealer_id") REFERENCES "public"."dealers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_searches" ADD CONSTRAINT "saved_searches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_options" ADD CONSTRAINT "vehicle_options_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "alert_matches_search_listing_idx" ON "alert_matches" USING btree ("saved_search_id","listing_id");--> statement-breakpoint
CREATE INDEX "api_usage_created_idx" ON "api_usage" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "decode_cache_key_idx" ON "decode_cache" USING btree ("provider","lookup_key");--> statement-breakpoint
CREATE INDEX "events_name_created_idx" ON "events" USING btree ("name","created_at");--> statement-breakpoint
CREATE INDEX "jobs_pending_idx" ON "jobs" USING btree ("status","run_after");--> statement-breakpoint
CREATE UNIQUE INDEX "listings_source_ref_idx" ON "listings" USING btree ("dealer_id","source","source_ref");--> statement-breakpoint
CREATE INDEX "listings_status_idx" ON "listings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "listings_vehicle_idx" ON "listings" USING btree ("vehicle_id");--> statement-breakpoint
CREATE UNIQUE INDEX "option_catalog_make_code_idx" ON "option_catalog" USING btree ("make","code");--> statement-breakpoint
CREATE INDEX "vehicle_options_code_idx" ON "vehicle_options" USING btree ("option_code");--> statement-breakpoint
CREATE INDEX "vehicles_make_model_idx" ON "vehicles" USING btree ("make","model","generation");