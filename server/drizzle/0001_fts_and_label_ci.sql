CREATE UNIQUE INDEX `labels_name_ci_uq` ON `labels` (lower(`name`));
--> statement-breakpoint
CREATE VIRTUAL TABLE `issues_fts` USING fts5(
  `key`, `title`, `description`, `comments_text`,
  tokenize = 'unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE TRIGGER `issues_fts_ai` AFTER INSERT ON `issues` BEGIN
  INSERT INTO `issues_fts`(rowid, `key`, `title`, `description`, `comments_text`)
  VALUES (new.id, new.key, new.title, new.description, '');
END;
--> statement-breakpoint
CREATE TRIGGER `issues_fts_au` AFTER UPDATE OF `title`, `description`, `key` ON `issues` BEGIN
  UPDATE `issues_fts` SET `key` = new.key, `title` = new.title, `description` = new.description
  WHERE rowid = new.id;
END;
--> statement-breakpoint
CREATE TRIGGER `issues_fts_ad` AFTER DELETE ON `issues` BEGIN
  DELETE FROM `issues_fts` WHERE rowid = old.id;
END;
--> statement-breakpoint
CREATE TRIGGER `comments_fts_ai` AFTER INSERT ON `comments` BEGIN
  UPDATE `issues_fts` SET `comments_text` =
    (SELECT coalesce(group_concat(`body`, char(10)), '') FROM `comments` WHERE `issue_id` = new.issue_id)
  WHERE rowid = new.issue_id;
END;
--> statement-breakpoint
CREATE TRIGGER `comments_fts_au` AFTER UPDATE OF `body` ON `comments` BEGIN
  UPDATE `issues_fts` SET `comments_text` =
    (SELECT coalesce(group_concat(`body`, char(10)), '') FROM `comments` WHERE `issue_id` = new.issue_id)
  WHERE rowid = new.issue_id;
END;
--> statement-breakpoint
CREATE TRIGGER `comments_fts_ad` AFTER DELETE ON `comments` BEGIN
  UPDATE `issues_fts` SET `comments_text` =
    (SELECT coalesce(group_concat(`body`, char(10)), '') FROM `comments` WHERE `issue_id` = old.issue_id)
  WHERE rowid = old.issue_id;
END;
