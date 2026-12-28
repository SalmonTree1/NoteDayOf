-- Slice 2/3: user-scoped custom tiers (contacts.tier stores the tier name).
CREATE TABLE IF NOT EXISTS tiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL COLLATE NOCASE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, name)
);

-- Seed the four PLAN defaults for every existing user (new users are seeded in upsertUser).
INSERT OR IGNORE INTO tiers (user_id, name)
SELECT id, 'Inner Circle' FROM users
UNION ALL SELECT id, 'Family' FROM users
UNION ALL SELECT id, 'Friend' FROM users
UNION ALL SELECT id, 'Work' FROM users;

CREATE INDEX IF NOT EXISTS idx_tiers_user ON tiers(user_id);
