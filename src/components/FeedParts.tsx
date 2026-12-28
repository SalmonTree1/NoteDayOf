import type { MouseEvent } from "react";
import { navigate } from "../lib/nav";
import { shortDate, weekday } from "../lib/dates";
import { wishLink, wishText } from "../lib/links";
import type { Contact } from "../lib/types";
import { Button } from "./ui/button";
import { AnimatedSubscribeButton } from "./ui/animated-subscribe-button";

// Click anywhere on a row to open the contact, except inner buttons/links.
export function openRow(e: MouseEvent, id: number) {
  if ((e.target as HTMLElement).closest("a, button")) return;
  navigate(`/contacts/${id}`);
}

// Mirrors the cron schedule (14d / 3d / 0d, or a custom lead); muted contacts get no badge.
export function reminderMilestone(contact: Contact, days: number): string | null {
  if (contact.reminder_lead_days === 0) return null;
  const lead = contact.reminder_lead_days ?? 14;
  if (days === 0) return "0d · wish";
  if (days === 3) return "3d · prep";
  if (days === lead) return `${lead}d · gift`;
  return null;
}

export function SectionHeader({ label, right }: { label: string; right: string }) {
  return (
    <div className="mt-6 flex items-center justify-between border-b border-line pb-2">
      <span className="font-mono text-[11px] tracking-wider text-faint sm:text-[12px]">{label}</span>
      <span className="font-mono text-[11px] text-faint sm:text-[12px]">{right}</span>
    </div>
  );
}

export function FeedSkeleton() {
  return (
    <div className="mt-6 space-y-2.5">
      <div className="h-4 w-24 animate-pulse rounded bg-field" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-start gap-4 border-b border-line/60 py-2.5">
          <div className="h-6 w-12 animate-pulse rounded bg-field" />
          <div className="flex-1 space-y-1.5">
            <div className="h-4 w-28 animate-pulse rounded bg-field" />
            <div className="h-3 w-20 animate-pulse rounded bg-field/70" />
          </div>
          <div className="h-4 w-16 animate-pulse rounded bg-field" />
        </div>
      ))}
    </div>
  );
}

function NameAndTags({ contact, age }: { contact: Contact; age: number | null }) {
  return (
    <>
      <a
        href={`/contacts/${contact.id}`}
        className="inline-block origin-left text-[14px] font-medium transition-transform hover:scale-[1.05] hover:text-ink hover:underline sm:text-[16px]"
      >
        {contact.name}
      </a>
      <div className="mt-0.5 text-[12px] text-muted sm:text-[13px]">
        {contact.tier}
        {age ? ` · Turns ${age}` : ""}
      </div>
      {(contact.tags ?? []).length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {(contact.tags ?? []).map((tag) => (
            <span key={tag} className="rounded-full bg-pill px-2 py-0.5 font-mono text-[10px] text-ink sm:text-[11px]">
              {tag}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

export function BirthdayRow({
  contact,
  date,
  days,
  year,
  onDelete,
  onToggleGift,
  giftDone,
  busy = false,
}: {
  contact: Contact;
  date: Date;
  days: number;
  year: number;
  onDelete: () => void;
  onToggleGift: (done: boolean) => void;
  giftDone: boolean;
  busy?: boolean;
}) {
  const age = contact.birth_year ? year - contact.birth_year : null;
  const milestone = reminderMilestone(contact, days);
  return (
    <div
      onClick={(e) => openRow(e, contact.id)}
      className="flex cursor-pointer items-start gap-4 border-b border-line/60 py-2.5 transition-colors hover:bg-[var(--row-hover)]"
    >
      <div className="w-12 shrink-0 font-mono text-[11px] leading-4 text-faint sm:text-[12px]">
        <div>{shortDate(contact.birth_month, contact.birth_day)}</div>
        <div>{weekday(date)}</div>
      </div>
      <div className="min-w-0 flex-1">
        <NameAndTags contact={contact} age={age} />
        {contact.notes && <p className="mt-0.5 text-[12px] text-faint sm:text-[13px]">{contact.notes}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap font-mono text-[11px] text-muted sm:text-[12px]">
        <span>In {days}d</span>
        {milestone && (
          <span className="rounded-full bg-pill px-2 py-0.5 font-mono text-[10px] text-ink">{milestone}</span>
        )}
        {contact.reminder_lead_days !== 0 && days <= (contact.reminder_lead_days ?? 14) && (
          <AnimatedSubscribeButton
            label="Order Gift"
            doneLabel="Gift ordered"
            done={giftDone}
            disabled={busy}
            onClick={() => onToggleGift(!giftDone)}
          />
        )}
        <Button variant="ghost" size="sm" disabled={busy} className="hover:text-danger" onClick={onDelete}>
          Delete
        </Button>
      </div>
    </div>
  );
}

export function TodayRow({
  contact,
  date,
  year,
  done,
  onDelete,
  onToggleWish,
  onCopyWish,
  busy = false,
}: {
  contact: Contact;
  date: Date;
  year: number;
  done: boolean;
  onDelete: () => void;
  onToggleWish: (done: boolean) => void;
  onCopyWish: (wish: string) => void;
  busy?: boolean;
}) {
  const age = contact.birth_year ? year - contact.birth_year : null;
  const wish = wishText(contact.name);
  const channel = contact.preferred_channel ?? "whatsapp";
  const href = wishLink(channel, contact.phone ?? "", contact.telegram ?? "", wish);
  const channelLabel = channel === "telegram" ? "Telegram" : channel === "sms" ? "SMS" : "WhatsApp";
  const milestone = reminderMilestone(contact, 0);

  return (
    <div
      onClick={(e) => openRow(e, contact.id)}
      className="cursor-pointer border-b border-line/60 py-3 transition-colors hover:bg-[var(--row-hover)]"
    >
      <div className="flex items-start gap-4">
        <div className="w-12 shrink-0 font-mono text-[11px] leading-4 text-faint sm:text-[12px]">
          <div>{shortDate(contact.birth_month, contact.birth_day)}</div>
          <div>{weekday(date)}</div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div>
              <NameAndTags contact={contact} age={age} />
            </div>
            <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap font-mono text-[11px] text-muted sm:text-[12px]">
              <span className="inline-block h-1.5 w-1.5 rounded-full border border-ring" />
              Today
              {milestone && (
                <span className="rounded-full bg-pill px-2 py-0.5 font-mono text-[10px] text-ink">{milestone}</span>
              )}
              <Button variant="ghost" size="sm" disabled={busy} className="hover:text-danger" onClick={onDelete}>
                Delete
              </Button>
            </div>
          </div>
          <p className="mt-2 text-[13px] text-ink/90 sm:text-[14px]">“{wish}”</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center justify-center rounded-full bg-accent px-3 text-[12px] font-medium text-white transition duration-150 hover:scale-[1.04] hover:bg-accent-hover active:scale-[0.98] sm:text-[13px]"
            >
              Open in {channelLabel} ↗
            </a>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => onCopyWish(wish)}>
              Copy wish
            </Button>
            <AnimatedSubscribeButton
              label="Send Wish"
              doneLabel="Wish sent"
              done={done}
              disabled={busy}
              onClick={() => onToggleWish(!done)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
