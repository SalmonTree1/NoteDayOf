-- Slice 3: real user tenancy, clean slate (zero orphan rows), rate limiting.

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT,
    slug TEXT NOT NULL UNIQUE,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    leap_day_rule TEXT NOT NULL DEFAULT 'feb28',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    window_start TEXT NOT NULL
);

-- Clean slate: remove all pre-tenancy rows so nothing is orphaned with user_id = ''.
DELETE FROM contact_tags;
DELETE FROM gift_ideas;
DELETE FROM past_gifts;
DELETE FROM completions;
DELETE FROM pending_entries;
DELETE FROM contacts;
DELETE FROM tags;

-- Tags must be unique per user, not globally (global uniqueness leaks tag names across tenants).
CREATE TABLE tags_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL COLLATE NOCASE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, name)
);
DROP TABLE tags;
ALTER TABLE tags_new RENAME TO tags;

ALTER TABLE contacts ADD COLUMN user_id TEXT NOT NULL DEFAULT '';
ALTER TABLE contact_tags ADD COLUMN user_id TEXT NOT NULL DEFAULT '';
ALTER TABLE gift_ideas ADD COLUMN user_id TEXT NOT NULL DEFAULT '';
ALTER TABLE past_gifts ADD COLUMN user_id TEXT NOT NULL DEFAULT '';
ALTER TABLE completions ADD COLUMN user_id TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_contacts_user ON contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_contact_tags_user ON contact_tags(user_id);
CREATE INDEX IF NOT EXISTS idx_gift_ideas_user ON gift_ideas(user_id);
CREATE INDEX IF NOT EXISTS idx_past_gifts_user ON past_gifts(user_id);
CREATE INDEX IF NOT EXISTS idx_pending_user ON pending_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_completions_user ON completions(user_id);
