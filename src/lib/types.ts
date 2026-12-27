import type { Channel } from "./links";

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
};

export type ConfirmTarget = { id: number; name: string };
export type Theme = "dark" | "light";
