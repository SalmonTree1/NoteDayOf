import type { Channel } from "./links";

// Tiers are user-defined in the `tiers` table; no hardcoded enum on the client.
export type Tier = string;
export type TierRow = { id: number; name: Tier };

export type Contact = {
  id: number;
  name: string;
  birth_month: number;
  birth_day: number;
  birth_year: number | null;
  notes: string | null;
  tags?: string[];
  completions?: { year: number; action: string }[];
  phone?: string;
  telegram?: string;
  preferred_channel?: Channel;
  tier: Tier;
  reminder_lead_days: number | null;
};

export type ConfirmTarget = { id: number; name: string };
export type Theme = "dark" | "light";
