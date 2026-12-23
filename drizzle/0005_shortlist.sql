CREATE TYPE "public"."found_car_status" AS ENUM('considering', 'viewed', 'rejected', 'gone');--> statement-breakpoint
CREATE TABLE "found_car_prices" (
	"id" serial PRIMARY KEY NOT NULL,
	"found_car_id" integer NOT NULL,
	"price" integer NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "found_cars" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"url" text,
	"title" text NOT NULL,
	"make" text NOT NULL,
	"model" text NOT NULL,
	"generation" text,
	"variant" text,
	"body" text,
	"fuel" text,
	"transmission" text,
	"model_year" smallint,
	"vrm" text,
	"vin" text,
	"price" integer NOT NULL,
	"mileage" integer,
	"advert_text" text DEFAULT '' NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "found_car_status" DEFAULT 'considering' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "found_car_prices" ADD CONSTRAINT "found_car_prices_found_car_id_found_cars_id_fk" FOREIGN KEY ("found_car_id") REFERENCES "public"."found_cars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "found_cars" ADD CONSTRAINT "found_cars_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "found_car_prices_car_idx" ON "found_car_prices" USING btree ("found_car_id");--> statement-breakpoint
CREATE INDEX "found_cars_user_idx" ON "found_cars" USING btree ("user_id");