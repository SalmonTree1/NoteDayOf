-- Slice 4: private tokenized calendar feed + deterministic reminder dedupe/status.

-- SQLite cannot ADD COLUMN with UNIQUE inline; enforce uniqueness with a partial-safe index.
ALTER TABLE users ADD COLUMN ics_token TEXT;
UPDATE users SET ics_token = lower(hex(randomblob(16))) WHERE ics_token IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_ics_token ON users(ics_token);

CREATE TABLE IF NOT EXISTS reminder_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    contact_id INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
    year INTEGER NOT NULL,
    offset_days INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    error TEXT,
    sent_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (contact_id, year, offset_days)
);

CREATE INDEX IF NOT EXISTS idx_reminder_logs_user ON reminder_logs(user_id, year);
