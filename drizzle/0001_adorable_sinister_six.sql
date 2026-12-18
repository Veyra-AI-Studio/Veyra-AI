CREATE TABLE `collection` (
	`id` text PRIMARY KEY NOT NULL,
	`member` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`saved` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `collection_by_member` ON `collection` (`member`,`kind`);--> statement-breakpoint
CREATE TABLE `memberships` (
	`member` text PRIMARY KEY NOT NULL,
	`customer` text,
	`plan` text DEFAULT 'free' NOT NULL,
	`status` text DEFAULT 'none' NOT NULL,
	`period_end` integer DEFAULT 0 NOT NULL,
	`cancel` integer DEFAULT 0 NOT NULL,
	`checked` integer DEFAULT 0 NOT NULL,
	`locked` integer DEFAULT 0 NOT NULL,
	`session` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `memberships_customer_unique` ON `memberships` (`customer`);--> statement-breakpoint
CREATE TABLE `prices` (
	`id` integer PRIMARY KEY NOT NULL,
	`pro` integer NOT NULL,
	`max` integer NOT NULL
);
