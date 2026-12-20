ALTER TABLE `prices` RENAME TO `prices_legacy`;
--> statement-breakpoint
CREATE TABLE `prices` (
	`id` integer PRIMARY KEY NOT NULL,
	`standard` integer DEFAULT 1499 NOT NULL,
	`plus` integer DEFAULT 2499 NOT NULL
);
--> statement-breakpoint
INSERT INTO `prices` (`id`,`standard`,`plus`) SELECT 1, `pro`, `max` FROM `prices_legacy` WHERE `id` = 1;
--> statement-breakpoint
DROP TABLE `prices_legacy`;
