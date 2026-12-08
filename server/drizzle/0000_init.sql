CREATE TABLE `analyses` (
	`id` text PRIMARY KEY NOT NULL,
	`instruction` text NOT NULL,
	`provider` text NOT NULL,
	`overview` text NOT NULL,
	`warnings` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `documents` (
	`id` text PRIMARY KEY NOT NULL,
	`analysis_id` text NOT NULL,
	`position` integer NOT NULL,
	`label` text NOT NULL,
	`filename` text NOT NULL,
	`kind` text,
	`mime` text,
	`size_bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`status` text NOT NULL,
	`error` text,
	`method` text,
	`page_count` integer,
	`char_count` integer NOT NULL,
	`truncated` integer NOT NULL,
	FOREIGN KEY (`analysis_id`) REFERENCES `analyses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `documents_analysis_idx` ON `documents` (`analysis_id`);--> statement-breakpoint
CREATE TABLE `facts` (
	`analysis_id` text NOT NULL,
	`fact_key` text NOT NULL,
	`document_id` text NOT NULL,
	`segment_key` text NOT NULL,
	`position` integer NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	`quote` text NOT NULL,
	`support` text NOT NULL,
	PRIMARY KEY(`analysis_id`, `fact_key`),
	FOREIGN KEY (`analysis_id`) REFERENCES `analyses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `facts_document_idx` ON `facts` (`document_id`);--> statement-breakpoint
CREATE TABLE `finding_facts` (
	`analysis_id` text NOT NULL,
	`finding_key` text NOT NULL,
	`fact_key` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`analysis_id`, `finding_key`, `fact_key`)
);
--> statement-breakpoint
CREATE TABLE `findings` (
	`analysis_id` text NOT NULL,
	`finding_key` text NOT NULL,
	`type` text NOT NULL,
	`position` integer NOT NULL,
	`title` text NOT NULL,
	`detail` text NOT NULL,
	`severity` text,
	`assessment` text,
	`missing_from` text,
	PRIMARY KEY(`analysis_id`, `finding_key`),
	FOREIGN KEY (`analysis_id`) REFERENCES `analyses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `segments` (
	`document_id` text NOT NULL,
	`segment_key` text NOT NULL,
	`position` integer NOT NULL,
	`location` text NOT NULL,
	`text` text NOT NULL,
	PRIMARY KEY(`document_id`, `segment_key`),
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
