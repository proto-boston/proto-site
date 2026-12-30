-- When each upvote was given, so what's gaining them now can be told from what gained them long ago
-- (.plans/protoverse-spec.md). Those from before this count, but not toward this week.

ALTER TABLE protoverse_likes ADD COLUMN created_at TEXT NOT NULL DEFAULT '';
