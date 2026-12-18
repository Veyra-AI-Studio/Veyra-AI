CREATE TABLE `billing_catalog` (
	`ref` text PRIMARY KEY NOT NULL,
	`stripe_id` text NOT NULL,
	`cents` integer NOT NULL,
	`tier` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `billing_catalog_stripe_id_unique` ON `billing_catalog` (`stripe_id`);--> statement-breakpoint
CREATE TABLE `stripe_events` (
	`id` text PRIMARY KEY NOT NULL,
	`processed` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `memberships` ADD `subscription` text;