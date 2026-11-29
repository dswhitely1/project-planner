-- ADR-010: comments written via MCP before the author column existed carried a
-- "**[Claude]** " body prefix (13 chars). Attribute them and strip the prefix.
-- The comments_fts_au trigger keeps the search index in sync.
UPDATE `comments`
SET `author` = 'claude', `body` = substr(`body`, 14)
WHERE substr(`body`, 1, 13) = '**[Claude]** ';
