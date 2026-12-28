import { api } from "../lib/api";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../components/ui/button";
import { PixelTitle } from "../components/ui/pixel-title";
import { AnimatedSubscribeButton } from "../components/ui/animated-subscribe-button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "../components/ui/context-menu";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { Input } from "../components/ui/input";
import { localToday, nextBirthday, shortDate, weekday, type LeapRule } from "../lib/dates";
import { wishLink, wishText, type Channel } from "../lib/links";
import type { Contact, TierRow } from "../lib/types";
import { ChannelPicker, EditContactDialog, GiftVault, Section } from "../components/ProfileParts";

type Idea = { id: number; title: string };
type Gift = { id: number; title: string; gifted_year: number | null };
type Profile = {
  contact: Contact & { phone: string; telegram: string; preferred_channel: Channel };
  tags: { id: number; name: string }[];
  ideas: Idea[];
  gifts: Gift[];
  completions: { year: number; action: string }[];
};

const REMINDER_OPTIONS = [
  { label: "Default (14d)", value: null },
  { label: "Mute", value: 0 },
  { label: "30d", value: 30 },
] as const;

export function ContactProfilePage({ id }: { id: number }) {
  const [data, setData] = useState<Profile | null>(null);
  const [missing, setMissing] = useState(false);
  const [allTags, setAllTags] = useState<{ id: number; name: string }[]>([]);
  const [tiers, setTiers] = useState<TierRow[]>([]);
  const [notes, setNotes] = useState("");
  const [showEdit, setShowEdit] = useState(false);
  const [customTag, setCustomTag] = useState("");
  const [toast, setToast] = useState("");
  const [timeZone, setTimeZone] = useState("UTC");
  const [leapRule, setLeapRule] = useState<LeapRule>("feb28");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [profile, tags, tierRes, me] = await Promise.all([
        api(`/contacts/${id}`).then((r) => (r.ok ? r.json<Profile>() : null)),
        api("/tags").then((r) => (r.ok ? r.json<{ tags: { id: number; name: string }[] }>() : null)),
        api("/tiers").then((r) => (r.ok ? r.json<{ tiers?: TierRow[] }>() : null)),
        api("/me").then((r) => (r.ok ? r.json<{ user?: { timezone?: string; leap_day_rule?: LeapRule } }>() : null)),
      ]);
      if (profile) {
        setMissing(false);
        setData(profile);
        setNotes(profile.contact.notes ?? "");
      } else setMissing(true);
      if (tags) setAllTags(tags.tags);
      if (tierRes?.tiers) setTiers(tierRes.tiers);
      if (me?.user?.timezone) setTimeZone(me.user.timezone);
      if (me?.user?.leap_day_rule) setLeapRule(me.user.leap_day_rule);
    } catch {
      setToast("Could not load contact");
    }
  }

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  async function patch(body: Record<string, unknown>, message: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      const res = await api(`/contacts/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json<{ error?: string }>().catch(() => ({ error: undefined }));
        setToast(err.error ?? "Could not save");
        return false;
      }
      setToast(message);
      await load();
      return true;
    } catch {
      setToast("Could not save");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveNotes(e: FormEvent) {
    e.preventDefault();
    await patch({ notes }, "Scratchpad saved");
  }

  async function toggleTag(name: string) {
    if (!data) return;
    const current = data.tags.map((t) => t.name);
    const next = current.some((t) => t.toLowerCase() === name.toLowerCase())
      ? current.filter((t) => t.toLowerCase() !== name.toLowerCase())
      : [...current, name];
    await patch({ tags: next }, "Tags saved");
  }

  async function deleteTagGlobal(tagId: number) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api(`/tags/${tagId}`, { method: "DELETE" });
      if (res.ok) {
        setToast("Tag deleted everywhere");
        await load();
      } else setToast("Could not delete tag");
    } catch {
      setToast("Could not delete tag");
    } finally {
      setBusy(false);
    }
  }

  async function toggleComplete(action: string, done: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      const year = localToday(timeZone).year;
      const res = await api(`/contacts/${id}/complete`, {
        method: "POST",
        body: JSON.stringify({ action, year, done }),
      });
      if (!res.ok) {
        setToast("Could not update action");
        return;
      }
      setData((prev) => {
        if (!prev) return prev;
        const other = prev.completions.filter((x) => !(x.year === year && x.action === action));
        return { ...prev, completions: done ? [...other, { year, action }] : other };
      });
    } catch {
      setToast("Could not update action");
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
    return <p className="mt-6 font-mono text-[11px] text-danger sm:text-[12px]">Contact not found.</p>;
  }

  if (!data) {
    return (
      <div className="mt-6 space-y-2.5">
        <div className="h-4 w-24 animate-pulse rounded bg-field" />
        <div className="h-8 w-44 animate-pulse rounded bg-field" />
        <div className="h-14 w-full animate-pulse rounded bg-field" />
      </div>
    );
  }

  const { contact, tags, ideas, gifts, completions } = data;
  const today = localToday(timeZone);
  const info = nextBirthday(contact.birth_month, contact.birth_day, today, leapRule);
  const age = contact.birth_year ? info.year - contact.birth_year : null;
  const channel = contact.preferred_channel || "whatsapp";
  const link = wishLink(channel, contact.phone ?? "", contact.telegram ?? "", wishText(contact.name));
  const channelLabel = channel === "telegram" ? "Telegram" : channel === "sms" ? "SMS" : "WhatsApp";
  const isDone = (action: string) =>
    completions.some((c) => c.year === today.year && c.action === action);

  async function copyWish() {
    try {
      await navigator.clipboard.writeText(wishText(contact.name));
      setToast("Wish copied");
    } catch {
      setToast("Could not copy wish");
    }
  }

  return (
    <>
      <a href="/" className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">
        Up Next / Contact
      </a>
      <PixelTitle text={contact.name} />
      <p className="mt-2 text-[12px] text-muted sm:text-[13px]">
        {contact.tier} · {shortDate(contact.birth_month, contact.birth_day)}
        {age ? ` · Turns ${age}` : ""} · {weekday(info.date)} · In {info.days}d
      </p>
      {contact.birth_month === 2 && contact.birth_day === 29 && (
        <p className="mt-1 font-mono text-[11px] text-faint">
          Leap day · observed {leapRule === "mar1" ? "Mar 1" : "Feb 28"} in non-leap years
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <ChannelPicker value={channel} onChange={(c) => patch({ preferred_channel: c }, "Channel saved")} />
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-8 items-center justify-center rounded-full bg-accent px-3 text-[12px] font-medium text-white transition duration-150 hover:scale-[1.04] hover:bg-accent-hover active:scale-[0.98] sm:text-[13px]"
        >
          Open in {channelLabel} ↗
        </a>
        <Button variant="ghost" size="sm" onClick={copyWish}>
          Copy wish
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setShowEdit(true)}>
          Edit contact
        </Button>
      </div>

      <Section label="01 / Context Scratchpad" right="Notes">
        <form onSubmit={saveNotes} className="space-y-2">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            placeholder="Sizes, favorite snacks, allergies, how you met..."
            className="w-full rounded-md bg-field p-3 text-[12px] text-ink placeholder:text-faint focus-visible:outline-1 focus-visible:outline-muted sm:text-[13px]"
          />
          <Button type="submit" size="sm" disabled={busy}>Save notes</Button>
        </form>
      </Section>

      <Section label="02 / Tags" right={`${tags.length} tags`}>
        <div className="flex flex-wrap items-center gap-2">
          {tags.map((t) => (
            <ContextMenu key={t.id}>
              <ContextMenuTrigger asChild>
                <button
                  type="button"
                  onClick={() => toggleTag(t.name)}
                  title="Click to unlink · Right-click to delete everywhere"
                  className="rounded-full bg-pill px-2.5 py-1 font-mono text-[11px] text-ink transition hover:scale-[1.04] hover:text-danger sm:text-[12px]"
                >
                  {t.name} ×
                </button>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuItem onSelect={() => deleteTagGlobal(t.id)} className="text-danger">
                  Delete “{t.name}” everywhere
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          ))}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm">+ Tag</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-[240px]">
              <DropdownMenuLabel>Your tags</DropdownMenuLabel>
              {allTags.map((t) => (
                <DropdownMenuItem
                  key={t.id}
                  onSelect={(e) => {
                    e.preventDefault();
                    toggleTag(t.name);
                  }}
                >
                  <span>{t.name}</span>
                  <span>{tags.some((c) => c.id === t.id) ? "✓" : ""}</span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuLabel>New tag</DropdownMenuLabel>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = customTag.trim();
                  if (name) {
                    toggleTag(name);
                    setCustomTag("");
                  }
                }}
                className="flex items-center gap-1.5 p-1.5"
              >
                <Input
                  value={customTag}
                  onChange={(e) => setCustomTag(e.target.value)}
                  placeholder="e.g. Coffee club"
                  className="h-8 min-w-0 flex-1 text-[12px]"
                />
                <Button type="submit" size="sm" disabled={busy} className="whitespace-nowrap shrink-0">Add</Button>
              </form>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </Section>

      <Section label="03 / Custom Reminder Rules" right="Override">
        <p className="text-[12px] text-muted sm:text-[13px]">Gift reminder lead time</p>
        <p className="mt-0.5 text-[11px] text-faint">Default is 14 days before; Mute disables alerts for this person.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {REMINDER_OPTIONS.map((option) => (
            <button
              key={option.label}
              type="button"
              disabled={busy}
              onClick={() => patch({ reminder_lead_days: option.value }, "Reminder rule saved")}
              className={`rounded-full px-3 py-1 font-mono text-[11px] transition hover:scale-[1.04] disabled:opacity-50 ${
                contact.reminder_lead_days === option.value ? "bg-pill text-ink" : "bg-field text-faint hover:text-ink"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </Section>

      <GiftVault
        contactId={id}
        ideas={ideas}
        gifts={gifts}
        onReload={load}
        onToast={setToast}
      />

      <Section label="05 / This year's action" right={String(today.year)}>
        <div className="flex flex-wrap gap-3">
          {[
            { action: "order_gift", label: "Order Gift", doneLabel: "Gift ordered" },
            { action: "send_wish", label: "Send Wish", doneLabel: "Wish sent" },
          ].map(({ action, label, doneLabel }) => (
            <AnimatedSubscribeButton
              key={action}
              label={label}
              doneLabel={doneLabel}
              done={isDone(action)}
              disabled={busy}
              onClick={() => toggleComplete(action, !isDone(action))}
              className="h-7 px-3 text-[11px] sm:text-[12px]"
            />
          ))}
        </div>
      </Section>

      {showEdit && (
        <EditContactDialog
          contact={contact}
          tiers={tiers.map((t) => t.name)}
          onClose={() => setShowEdit(false)}
          onSave={async (body, close) => {
            if (await patch(body, "Contact saved")) close();
          }}
        />
      )}
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex justify-center px-4">
          <div className="animate-pop rounded-full border border-line bg-panel px-3 py-2 font-mono text-[11px] text-ink shadow-2xl sm:text-[12px]">
            {toast}
          </div>
        </div>
      )}
    </>
  );
}
