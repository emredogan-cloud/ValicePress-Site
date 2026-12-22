CREATE TABLE "library_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event" text NOT NULL,
	"view" text,
	"because" text,
	"reason" text,
	"quality" text,
	"motion" text,
	"shelf" text,
	"position" integer,
	"book_slug" text,
	"input" text,
	"first_frame_ms" integer,
	"revealed_ms" integer,
	"via" text,
	"outcome" text,
	"props" jsonb,
	"path" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "library_events_event_created_idx" ON "library_events" USING btree ("event","created_at");--> statement-breakpoint
CREATE INDEX "library_events_book_idx" ON "library_events" USING btree ("book_slug");