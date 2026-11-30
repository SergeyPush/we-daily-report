CREATE TABLE "dispatches" (
	"dispatch_date" date PRIMARY KEY NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"tg_message_id" bigint
);
--> statement-breakpoint
CREATE TABLE "report_links" (
	"token" text PRIMARY KEY NOT NULL,
	"reporter_id" integer NOT NULL,
	"report_date" date NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_links_reporter_id_report_date_unique" UNIQUE("reporter_id","report_date")
);
--> statement-breakpoint
CREATE TABLE "reporters" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"reporter_id" integer NOT NULL,
	"report_date" date NOT NULL,
	"done_today" text NOT NULL,
	"problems" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone,
	"tg_status" text DEFAULT 'pending' NOT NULL,
	"tg_message_id" bigint,
	"tg_attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "reports_reporter_id_report_date_unique" UNIQUE("reporter_id","report_date")
);
--> statement-breakpoint
ALTER TABLE "report_links" ADD CONSTRAINT "report_links_reporter_id_reporters_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."reporters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_reporters_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."reporters"("id") ON DELETE no action ON UPDATE no action;