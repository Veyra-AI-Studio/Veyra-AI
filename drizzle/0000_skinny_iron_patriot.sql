CREATE TABLE `quota` (
	`key` text PRIMARY KEY NOT NULL,
	`window` integer NOT NULL,
	`used` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `studio` (
	`id` integer PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`brand` text NOT NULL
);
