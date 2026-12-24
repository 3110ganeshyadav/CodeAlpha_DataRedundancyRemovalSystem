CREATE TABLE `events` (
	`owner` text NOT NULL,
	`seq` integer NOT NULL,
	`detail` text NOT NULL,
	PRIMARY KEY(`owner`, `seq`)
);
--> statement-breakpoint
CREATE TABLE `records` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`batch` integer NOT NULL,
	`cells` text NOT NULL,
	`fingerprint` text NOT NULL,
	`email` text,
	`external_id` text,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `unique_normalized_row` ON `records` (`owner`,`fingerprint`);--> statement-breakpoint
CREATE UNIQUE INDEX `unique_email` ON `records` (`owner`,`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `unique_record_id` ON `records` (`owner`,`external_id`);