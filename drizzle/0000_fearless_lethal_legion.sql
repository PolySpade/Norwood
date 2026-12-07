CREATE TABLE `breathing_session` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`local_date` text NOT NULL,
	`preset_id` text,
	`inhale_seconds` integer NOT NULL,
	`hold_seconds` integer DEFAULT 0 NOT NULL,
	`exhale_seconds` integer NOT NULL,
	`planned_duration_seconds` integer NOT NULL,
	`duration_seconds` integer,
	`started_at` integer NOT NULL,
	`completed_at` integer,
	`stress_before` integer,
	`stress_after` integer,
	CONSTRAINT "breathing_session_local_date_format" CHECK("breathing_session"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "breathing_session_inhale_seconds_min" CHECK("breathing_session"."inhale_seconds" >= 1),
	CONSTRAINT "breathing_session_hold_seconds_min" CHECK("breathing_session"."hold_seconds" >= 0),
	CONSTRAINT "breathing_session_exhale_seconds_min" CHECK("breathing_session"."exhale_seconds" >= 1),
	CONSTRAINT "breathing_session_planned_duration_range" CHECK("breathing_session"."planned_duration_seconds" between 120 and 600),
	CONSTRAINT "breathing_session_duration_seconds_min" CHECK("breathing_session"."duration_seconds" >= 0),
	CONSTRAINT "breathing_session_stress_before_range" CHECK("breathing_session"."stress_before" between 1 and 5),
	CONSTRAINT "breathing_session_stress_after_range" CHECK("breathing_session"."stress_after" between 1 and 5)
);
--> statement-breakpoint
CREATE INDEX `breathing_session_local_date_idx` ON `breathing_session` (`local_date`);--> statement-breakpoint
CREATE TABLE `checkin_evening` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`local_date` text NOT NULL,
	`stress` integer NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	CONSTRAINT "checkin_evening_local_date_format" CHECK("checkin_evening"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "checkin_evening_stress_range" CHECK("checkin_evening"."stress" between 1 and 5)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `checkin_evening_local_date_live_uq` ON `checkin_evening` (`local_date`) WHERE deleted_at is null;--> statement-breakpoint
CREATE TABLE `checkin_morning` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`local_date` text NOT NULL,
	`sleep_quality` integer NOT NULL,
	`wearable_sleep_minutes` integer,
	CONSTRAINT "checkin_morning_local_date_format" CHECK("checkin_morning"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "checkin_morning_sleep_quality_range" CHECK("checkin_morning"."sleep_quality" between 1 and 5),
	CONSTRAINT "checkin_morning_wearable_sleep_minutes_min" CHECK("checkin_morning"."wearable_sleep_minutes" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `checkin_morning_local_date_live_uq` ON `checkin_morning` (`local_date`) WHERE deleted_at is null;--> statement-breakpoint
CREATE TABLE `consent_record` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`purpose` text NOT NULL,
	`granted` integer NOT NULL,
	`policy_version` text NOT NULL,
	`recorded_at` integer NOT NULL,
	`withdrawn_at` integer
);
--> statement-breakpoint
CREATE INDEX `consent_record_purpose_recorded_at_idx` ON `consent_record` (`purpose`,`recorded_at`);--> statement-breakpoint
CREATE TABLE `content_version` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`version` text NOT NULL,
	`source` text NOT NULL,
	`applied_at` integer NOT NULL,
	CONSTRAINT "content_version_source_valid" CHECK("content_version"."source" in ('bundled', 'remote'))
);
--> statement-breakpoint
CREATE INDEX `content_version_applied_at_idx` ON `content_version` (`applied_at`);--> statement-breakpoint
CREATE TABLE `habit` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`source_kind` text NOT NULL,
	`source_collection` text,
	`source_id` text,
	`name` text,
	`timer_seconds` integer,
	`archived` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "habit_source_kind_valid" CHECK("habit"."source_kind" in ('database', 'user')),
	CONSTRAINT "habit_source_complete" CHECK(("habit"."source_kind" = 'database' and "habit"."source_id" is not null) or ("habit"."source_kind" = 'user' and "habit"."name" is not null)),
	CONSTRAINT "habit_timer_seconds_positive" CHECK("habit"."timer_seconds" >= 1)
);
--> statement-breakpoint
CREATE INDEX `habit_source_idx` ON `habit` (`source_kind`,`source_id`);--> statement-breakpoint
CREATE TABLE `habit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`habit_id` text NOT NULL,
	`local_date` text NOT NULL,
	`status` text NOT NULL,
	`logged_at` integer NOT NULL,
	FOREIGN KEY (`habit_id`) REFERENCES `habit`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "habit_log_local_date_format" CHECK("habit_log"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "habit_log_status_valid" CHECK("habit_log"."status" in ('done', 'skipped'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `habit_log_habit_date_live_uq` ON `habit_log` (`habit_id`,`local_date`) WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX `habit_log_local_date_idx` ON `habit_log` (`local_date`);--> statement-breakpoint
CREATE TABLE `habit_schedule` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`habit_id` text NOT NULL,
	`days_of_week` text NOT NULL,
	`time_of_day` text,
	`reminder_enabled` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`habit_id`) REFERENCES `habit`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "habit_schedule_time_of_day_format" CHECK("habit_schedule"."time_of_day" glob '[0-2][0-9]:[0-5][0-9]')
);
--> statement-breakpoint
CREATE INDEX `habit_schedule_habit_id_idx` ON `habit_schedule` (`habit_id`);--> statement-breakpoint
CREATE TABLE `hair_profile` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`answers` text NOT NULL,
	`quick_pick_id` text,
	`sex` text,
	`completed_at` integer,
	CONSTRAINT "hair_profile_sex_valid" CHECK("hair_profile"."sex" in ('female', 'male', 'prefer_not_to_say'))
);
--> statement-breakpoint
CREATE TABLE `health_daily_summary` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`provider` text NOT NULL,
	`local_date` text NOT NULL,
	`sleep_minutes` integer,
	`sleep_deep_minutes` integer,
	`sleep_rem_minutes` integer,
	`sleep_light_minutes` integer,
	`sleep_awake_minutes` integer,
	`resting_heart_rate` integer,
	`hrv_value` real,
	`hrv_metric` text,
	`steps` integer,
	CONSTRAINT "health_daily_summary_provider_valid" CHECK("health_daily_summary"."provider" in ('apple_healthkit', 'health_connect', 'google_health')),
	CONSTRAINT "health_daily_summary_local_date_format" CHECK("health_daily_summary"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "health_daily_summary_hrv_metric_valid" CHECK("health_daily_summary"."hrv_metric" in ('sdnn', 'rmssd')),
	CONSTRAINT "health_daily_summary_hrv_pair" CHECK(("health_daily_summary"."hrv_value" is null) = ("health_daily_summary"."hrv_metric" is null)),
	CONSTRAINT "health_daily_summary_sleep_minutes_min" CHECK("health_daily_summary"."sleep_minutes" >= 0),
	CONSTRAINT "health_daily_summary_steps_min" CHECK("health_daily_summary"."steps" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `health_daily_summary_provider_date_live_uq` ON `health_daily_summary` (`provider`,`local_date`) WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX `health_daily_summary_local_date_idx` ON `health_daily_summary` (`local_date`);--> statement-breakpoint
CREATE TABLE `life_event` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`type` text NOT NULL,
	`local_date` text NOT NULL,
	`note` text,
	CONSTRAINT "life_event_type_valid" CHECK("life_event"."type" in ('illness', 'major_stressor', 'diet_change', 'new_medicine')),
	CONSTRAINT "life_event_local_date_format" CHECK("life_event"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
);
--> statement-breakpoint
CREATE INDEX `life_event_local_date_idx` ON `life_event` (`local_date`);--> statement-breakpoint
CREATE TABLE `patch_test` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`routine_id` text NOT NULL,
	`started_at` integer NOT NULL,
	`check_24h_result` text,
	`check_24h_at` integer,
	`check_48h_result` text,
	`check_48h_at` integer,
	`outcome` text DEFAULT 'pending' NOT NULL,
	CONSTRAINT "patch_test_check_24h_result_valid" CHECK("patch_test"."check_24h_result" in ('no_reaction', 'reaction')),
	CONSTRAINT "patch_test_check_48h_result_valid" CHECK("patch_test"."check_48h_result" in ('no_reaction', 'reaction')),
	CONSTRAINT "patch_test_outcome_valid" CHECK("patch_test"."outcome" in ('pending', 'passed', 'reaction', 'abandoned'))
);
--> statement-breakpoint
CREATE INDEX `patch_test_routine_id_idx` ON `patch_test` (`routine_id`);--> statement-breakpoint
CREATE TABLE `photo` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`session_id` text NOT NULL,
	`view_id` text NOT NULL,
	`encrypted_file_path` text NOT NULL,
	`captured_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `photo_session`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `photo_session_view_live_uq` ON `photo` (`session_id`,`view_id`) WHERE deleted_at is null;--> statement-breakpoint
CREATE INDEX `photo_view_id_idx` ON `photo` (`view_id`);--> statement-breakpoint
CREATE TABLE `photo_session` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`local_date` text NOT NULL,
	`journal_note` text,
	CONSTRAINT "photo_session_local_date_format" CHECK("photo_session"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
);
--> statement-breakpoint
CREATE INDEX `photo_session_local_date_idx` ON `photo_session` (`local_date`);--> statement-breakpoint
CREATE TABLE `routine_run` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`routine_kind` text NOT NULL,
	`routine_id` text NOT NULL,
	`parent_run_id` text,
	`local_date` text NOT NULL,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`region_id` text,
	`started_at` integer NOT NULL,
	`completed_at` integer,
	`stress_before` integer,
	`stress_after` integer,
	FOREIGN KEY (`parent_run_id`) REFERENCES `routine_run`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "routine_run_routine_kind_valid" CHECK("routine_run"."routine_kind" in ('massage', 'care', 'custom')),
	CONSTRAINT "routine_run_status_valid" CHECK("routine_run"."status" in ('in_progress', 'completed', 'abandoned', 'skipped')),
	CONSTRAINT "routine_run_local_date_format" CHECK("routine_run"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "routine_run_stress_before_range" CHECK("routine_run"."stress_before" between 1 and 5),
	CONSTRAINT "routine_run_stress_after_range" CHECK("routine_run"."stress_after" between 1 and 5)
);
--> statement-breakpoint
CREATE INDEX `routine_run_local_date_idx` ON `routine_run` (`local_date`);--> statement-breakpoint
CREATE INDEX `routine_run_routine_idx` ON `routine_run` (`routine_kind`,`routine_id`);--> statement-breakpoint
CREATE INDEX `routine_run_parent_run_id_idx` ON `routine_run` (`parent_run_id`);--> statement-breakpoint
CREATE TABLE `routine_step_log` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`run_id` text NOT NULL,
	`step_index` integer NOT NULL,
	`step_id` text,
	`started_at` integer NOT NULL,
	`completed_at` integer,
	`planned_seconds` integer,
	`elapsed_seconds` integer,
	`skipped` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `routine_run`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "routine_step_log_step_index_min" CHECK("routine_step_log"."step_index" >= 0),
	CONSTRAINT "routine_step_log_planned_seconds_min" CHECK("routine_step_log"."planned_seconds" >= 0),
	CONSTRAINT "routine_step_log_elapsed_seconds_min" CHECK("routine_step_log"."elapsed_seconds" >= 0)
);
--> statement-breakpoint
CREATE INDEX `routine_step_log_run_id_idx` ON `routine_step_log` (`run_id`,`step_index`);--> statement-breakpoint
CREATE TABLE `scalp_checkin` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`local_date` text NOT NULL,
	`itch` integer NOT NULL,
	`flaking` integer NOT NULL,
	`oiliness` integer NOT NULL,
	`tenderness` integer NOT NULL,
	`shedding_vs_usual` text NOT NULL,
	`shedding_or_breakage` text,
	CONSTRAINT "scalp_checkin_local_date_format" CHECK("scalp_checkin"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
	CONSTRAINT "scalp_checkin_itch_range" CHECK("scalp_checkin"."itch" between 0 and 3),
	CONSTRAINT "scalp_checkin_flaking_range" CHECK("scalp_checkin"."flaking" between 0 and 3),
	CONSTRAINT "scalp_checkin_oiliness_range" CHECK("scalp_checkin"."oiliness" between 0 and 3),
	CONSTRAINT "scalp_checkin_tenderness_range" CHECK("scalp_checkin"."tenderness" between 0 and 3),
	CONSTRAINT "scalp_checkin_shedding_vs_usual_valid" CHECK("scalp_checkin"."shedding_vs_usual" in ('less', 'same', 'more')),
	CONSTRAINT "scalp_checkin_shedding_or_breakage_valid" CHECK("scalp_checkin"."shedding_or_breakage" in ('shedding', 'breakage', 'not_sure'))
);
--> statement-breakpoint
CREATE INDEX `scalp_checkin_local_date_idx` ON `scalp_checkin` (`local_date`);--> statement-breakpoint
CREATE TABLE `side_effect` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`note` text NOT NULL,
	`local_date` text NOT NULL,
	`treatment_id` text,
	FOREIGN KEY (`treatment_id`) REFERENCES `treatment`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "side_effect_local_date_format" CHECK("side_effect"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
);
--> statement-breakpoint
CREATE INDEX `side_effect_local_date_idx` ON `side_effect` (`local_date`);--> statement-breakpoint
CREATE INDEX `side_effect_treatment_id_idx` ON `side_effect` (`treatment_id`);--> statement-breakpoint
CREATE TABLE `supplement` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`name` text NOT NULL,
	`schedule` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `treatment` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`preset_id` text NOT NULL,
	`name` text,
	`variant` text,
	`strength` text,
	`schedule` text NOT NULL,
	`reminder_enabled` integer DEFAULT true NOT NULL,
	`gate_confirmed_at` integer,
	`course_start_date` text,
	`paused` integer DEFAULT false NOT NULL,
	`ended_at` integer,
	CONSTRAINT "treatment_course_start_date_format" CHECK("treatment"."course_start_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
);
--> statement-breakpoint
CREATE INDEX `treatment_preset_id_idx` ON `treatment` (`preset_id`);--> statement-breakpoint
CREATE TABLE `treatment_log` (
	`id` text PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`treatment_id` text NOT NULL,
	`taken_at` integer NOT NULL,
	`local_date` text NOT NULL,
	FOREIGN KEY (`treatment_id`) REFERENCES `treatment`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "treatment_log_local_date_format" CHECK("treatment_log"."local_date" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
);
--> statement-breakpoint
CREATE INDEX `treatment_log_treatment_date_idx` ON `treatment_log` (`treatment_id`,`local_date`);--> statement-breakpoint
CREATE INDEX `treatment_log_local_date_idx` ON `treatment_log` (`local_date`);