-- Slice 2/3 gaps: relationship tier filters and per-contact reminder overrides.
-- Both columns are additive with safe defaults for existing rows.
-- reminder_lead_days: NULL = default 14-day schedule, 0 = mute, N > 0 = N-day advance.
ALTER TABLE contacts ADD COLUMN tier TEXT NOT NULL DEFAULT 'Friend';
ALTER TABLE contacts ADD COLUMN reminder_lead_days INTEGER;
