CREATE TABLE `certificates` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`district_id` text NOT NULL,
	`score` integer NOT NULL,
	`score_band` text NOT NULL,
	`issued_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`revoked_at` integer,
	`revoked_reason` text,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `certificates_user_idx` ON `certificates` (`user_id`);--> statement-breakpoint
CREATE TABLE `daily_results` (
	`user_id` text NOT NULL,
	`day` integer NOT NULL,
	`tries` integer NOT NULL,
	`correct` integer NOT NULL,
	`category_correct` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`user_id`, `day`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `district_waitlist` (
	`email` text NOT NULL,
	`district_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`email`, `district_id`)
);
--> statement-breakpoint
CREATE TABLE `drill_stats` (
	`user_id` text PRIMARY KEY NOT NULL,
	`correct` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`streak` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `exam_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`district_id` text NOT NULL,
	`seed` text NOT NULL,
	`started_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`submitted_at` integer,
	`score` integer,
	`passed` integer,
	`answers` text,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `exam_attempts_user_idx` ON `exam_attempts` (`user_id`,`district_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `gauntlet_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`week` integer NOT NULL,
	`seed` text NOT NULL,
	`started_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`finished_at` integer,
	`correct` integer,
	`ms` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `gauntlet_week_idx` ON `gauntlet_runs` (`week`,`correct`);--> statement-breakpoint
CREATE INDEX `gauntlet_user_idx` ON `gauntlet_runs` (`user_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`attempt_id` text,
	`page` text NOT NULL,
	`text` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `user_badges` (
	`user_id` text NOT NULL,
	`badge_id` text NOT NULL,
	`earned_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`evidence` text,
	PRIMARY KEY(`user_id`, `badge_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `user_badges_badge_idx` ON `user_badges` (`badge_id`);--> statement-breakpoint
ALTER TABLE `attempts` ADD `history` text;--> statement-breakpoint
ALTER TABLE `attempts` ADD `verify` text;--> statement-breakpoint
ALTER TABLE `attempts` ADD `proof` text;--> statement-breakpoint
ALTER TABLE `attempts` ADD `fresh` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `attempts` ADD `shipped` text;--> statement-breakpoint
ALTER TABLE `consequences` ADD `postmortem` text;--> statement-breakpoint
ALTER TABLE `consequences` ADD `notified_at` integer;--> statement-breakpoint
ALTER TABLE `waitlist` ADD `team_size` text;--> statement-breakpoint
ALTER TABLE `waitlist` ADD `role` text;