CREATE TABLE `challenge_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`challenge_id` text NOT NULL,
	`user_id` text NOT NULL,
	`score` integer DEFAULT 0 NOT NULL,
	`time_ms` integer,
	`attempts` integer DEFAULT 0 NOT NULL,
	`details` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`challenge_id`) REFERENCES `weekly_challenges`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `challenge_entries_user_idx` ON `challenge_entries` (`challenge_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `challenge_entries_rank_idx` ON `challenge_entries` (`challenge_id`,`score`);--> statement-breakpoint
CREATE TABLE `email_sends` (
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`ref_id` text NOT NULL,
	`status` text DEFAULT 'sent' NOT NULL,
	`sent_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`user_id`, `kind`, `ref_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `email_sends_ref_idx` ON `email_sends` (`kind`,`ref_id`);--> statement-breakpoint
CREATE TABLE `weekly_challenges` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`kind` text NOT NULL,
	`config` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`announced_at` integer,
	`created_by` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weekly_challenges_slug_idx` ON `weekly_challenges` (`slug`);--> statement-breakpoint
CREATE INDEX `weekly_challenges_window_idx` ON `weekly_challenges` (`status`,`starts_at`);--> statement-breakpoint
CREATE TABLE `xp_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`amount` integer NOT NULL,
	`source` text NOT NULL,
	`ref_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `xp_events_created_idx` ON `xp_events` (`created_at`);--> statement-breakpoint
CREATE INDEX `xp_events_user_idx` ON `xp_events` (`user_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `user` ADD `avatar_seed` text;--> statement-breakpoint
ALTER TABLE `user` ADD `role` text DEFAULT 'player' NOT NULL;--> statement-breakpoint
-- Backfill (hand-written): one ledger row per player with XP, so all-time totals and the ledger agree.
INSERT INTO `xp_events` (`id`, `user_id`, `amount`, `source`, `ref_id`, `created_at`)
	SELECT 'backfill-' || `id`, `id`, `xp`, 'other', 'backfill', `created_at` FROM `user` WHERE `xp` != 0;
