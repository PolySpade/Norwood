CREATE TABLE `app_preference` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`key` text NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `app_preference_key_live_uq` ON `app_preference` (`key`) WHERE deleted_at is null;--> statement-breakpoint
CREATE TABLE `custom_routine` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`name` text NOT NULL,
	`steps` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `refill_reminder` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`name` text NOT NULL,
	`cadence_days` integer NOT NULL,
	`last_restocked_date` text NOT NULL,
	`treatment_id` text,
	`reminder_enabled` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`treatment_id`) REFERENCES `treatment`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "refill_reminder_cadence_days_positive" CHECK("refill_reminder"."cadence_days" >= 1),
	CONSTRAINT "refill_reminder_last_restocked_date_format" CHECK("refill_reminder"."last_restocked_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
);
--> statement-breakpoint
CREATE INDEX `refill_reminder_treatment_id_idx` ON `refill_reminder` (`treatment_id`);