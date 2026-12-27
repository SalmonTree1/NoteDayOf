import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { localToday, nextBirthday, SHORT_MONTHS, shortDate, type LeapRule } from "../lib/dates";
import type { ConfirmTarget, Contact } from "../lib/types";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { PixelTitle } from "./ui/pixel-title";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "./ui/context-menu";
import { AddContactDialog } from "./AddContactDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { BirthdayRow, FeedSkeleton, SectionHeader, TodayRow } from "./FeedParts";

function Toast({ message }: { message: string }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex justify-center px-4">
      <div className="animate-pop rounded-full border border-line bg-panel px-3 py-2 font-mono text-[11px] text-ink shadow-2xl sm:text-[12px]">
        {message}
      </div>
    </div>
  );
}

export function Home() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ConfirmTarget | null>(null);
  const [toast, setToast] = useState("");
  const [tagFilter, setTagFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [tagIds, setTagIds] = useState<{ id: number; name: string }[]>([]);
  const [timeZone, setTimeZone] = useState("UTC");
  const [leapRule, setLeapRule] = useState<LeapRule>("feb28");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  async function load() {
    try {
      const [res, tagRes, meRes] = await Promise.all([api("/api/contacts"), api("/api/tags"), api("/api/me")]);
      if (!res.ok) throw new Error("Could not load contacts");
      const data = await res.json<{ contacts?: Contact[] }>();
      const tags = await tagRes.json<{ tags?: { id: number; name: string }[] }>().catch(() => ({ tags: [] }));
      const me = await meRes.json<{ user?: { timezone?: string; leap_day_rule?: LeapRule } }>().catch(() => ({ user: undefined }));
      setContacts(data.contacts ?? []);
      setTagIds(tags.tags ?? []);
      if (me.user?.timezone) setTimeZone(me.user.timezone);
      if (me.user?.leap_day_rule) setLeapRule(me.user.leap_day_rule);
    } catch {
      setToast("Could not load contacts");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function removeContact(target: ConfirmTarget, close: () => void) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api(`/api/contacts/${target.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not delete contact");
      close();
      setToast(`Deleted ${target.name}`);
      await load();
    } catch {
      close();
      setToast("Could not delete contact");
    } finally {
      setBusy(false);
    }
  }

  async function deleteTag(tagId: number, name: string) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api(`/api/tags/${tagId}`, { method: "DELETE" });
      if (!res.ok) {
        setToast("Could not delete tag");
        return;
      }
      if (tagFilter.toLowerCase() === name.toLowerCase()) setTagFilter("All");
      setToast("Tag deleted everywhere");
      await load();
    } catch {
      setToast("Could not delete tag");
    } finally {
      setBusy(false);
    }
  }

  async function toggleComplete(contact: Contact, action: string, done: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      const year = localToday(timeZone).year;
      const res = await api(`/api/contacts/${contact.id}/complete`, {
        method: "POST",
        body: JSON.stringify({ action, year, done }),
      });
      if (!res.ok) {
        setToast("Could not update action");
        return;
      }
      setContacts((prev) =>
        prev.map((c) => {
          if (c.id !== contact.id) return c;
          const other = (c.completions ?? []).filter((x) => !(x.year === year && x.action === action));
          return { ...c, completions: done ? [...other, { year, action }] : other };
        }),
      );
    } catch {
      setToast("Could not update action");
    } finally {
      setBusy(false);
    }
  }

  // Only real tags from the DB become filter chips, so deleting one removes it immediately.
  const allTags = Array.from(new Set(tagIds.map((t) => t.name))).sort();
  const today = localToday(timeZone);
  const withDates = contacts
    .filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase()))
    .filter((c) => tagFilter === "All" || (c.tags ?? []).some((t) => t.toLowerCase() === tagFilter.toLowerCase()))
    .map((contact) => ({ contact, ...nextBirthday(contact.birth_month, contact.birth_day, today, leapRule) }));
  const todayList = withDates.filter((item) => item.days === 0);
  const soonList = withDates.filter((item) => item.days > 0 && item.days <= 30).sort((a, b) => a.days - b.days);
  const laterList = withDates.filter((item) => item.days > 30).sort((a, b) => a.days - b.days);
  const todayLabel = new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone,
  }).format(new Date()).toUpperCase();
  const year = today.year;
  const isDone = (contact: Contact, action: string) =>
    (contact.completions ?? []).some((c) => c.year === year && c.action === action);

  function askDelete(contact: Contact) {
    setConfirmDelete({ id: contact.id, name: contact.name });
  }

  async function copyWish(wish: string) {
    try {
      await navigator.clipboard.writeText(wish);
      setToast("Wish copied");
    } catch {
      setToast("Could not copy wish");
    }
  }

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">
        {todayLabel}
      </p>
      <PixelTitle text="Up Next" />
      <p className="mt-2 text-[13px] text-muted sm:text-[14px]">
        A 30-day look at the birthdays coming up.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">
          Contacts
        </span>
        <button
          type="button"
          onClick={() => setTagFilter("All")}
          className={`rounded-full px-2.5 py-1 font-mono text-[11px] transition hover:scale-[1.04] sm:text-[12px] ${
            tagFilter === "All" ? "bg-pill text-ink" : "text-faint hover:text-ink"
          }`}
        >
          All
        </button>
        {allTags.map((tag) => {
          const match = tagIds.find((t) => t.name.toLowerCase() === tag.toLowerCase());
          const chip = (
            <button
              type="button"
              onClick={() => setTagFilter(tag)}
              className={`rounded-full px-2.5 py-1 font-mono text-[11px] transition hover:scale-[1.04] sm:text-[12px] ${
                tagFilter.toLowerCase() === tag.toLowerCase() ? "bg-pill text-ink" : "text-faint hover:text-ink"
              }`}
            >
              {tag}
            </button>
          );
          return match ? (
            <ContextMenu key={tag}>
              <ContextMenuTrigger asChild>{chip}</ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuItem onSelect={() => deleteTag(match.id, tag)} className="text-danger">
                  Delete “{tag}” everywhere
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          ) : (
            <span key={tag}>{chip}</span>
          );
        })}
        <Button size="sm" onClick={() => setShowForm(true)}>+ Add contact</Button>
      </div>

      <div className="mt-2">
        <Input
          placeholder="Search by name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9"
        />
      </div>

      {loading && <FeedSkeleton />}

      {!loading && (
        <>
          <SectionHeader
            label="01 / Today"
            right={`${todayList.length} ${todayList.length === 1 ? "birthday" : "birthdays"}`}
          />
          {todayList.length === 0 && (
            <p className="py-4 text-[12px] text-faint sm:text-[13px]">No birthdays today.</p>
          )}
          {todayList.map(({ contact, date, year: nextYear }) => (
            <TodayRow
              key={contact.id}
              contact={contact}
              date={date}
              year={nextYear}
              done={isDone(contact, "send_wish")}
              onDelete={() => askDelete(contact)}
              onToggleWish={(done) => toggleComplete(contact, "send_wish", done)}
              onCopyWish={copyWish}
            />
          ))}

          <SectionHeader label="02 / Coming up" right="Next 30 days" />
          {soonList.length === 0 && (
            <p className="py-4 text-[12px] text-faint sm:text-[13px]">No birthdays in the next 30 days.</p>
          )}
          {soonList.map(({ contact, date, days, year: nextYear }) => (
            <BirthdayRow
              key={contact.id}
              contact={contact}
              date={date}
              days={days}
              year={nextYear}
              onDelete={() => askDelete(contact)}
              onToggleGift={(done) => toggleComplete(contact, "order_gift", done)}
              giftDone={isDone(contact, "order_gift")}
            />
          ))}

          <SectionHeader
            label="03 / Later"
            right={`${laterList.length} ${laterList.length === 1 ? "birthday" : "birthdays"}`}
          />
          {laterList.length === 0 && (
            <p className="py-4 text-[12px] text-faint sm:text-[13px]">No more birthdays ahead.</p>
          )}
          {laterList.map(({ contact, date, days, year: nextYear }) => (
            <BirthdayRow
              key={contact.id}
              contact={contact}
              date={date}
              days={days}
              year={nextYear}
              onDelete={() => askDelete(contact)}
              onToggleGift={(done) => toggleComplete(contact, "order_gift", done)}
              giftDone={isDone(contact, "order_gift")}
            />
          ))}

          <div className="flex items-center justify-between pt-4 font-mono text-[11px] text-faint sm:text-[12px]">
            <span>
              {SHORT_MONTHS[today.month - 1]} {today.day} -{" "}
              {shortDate(
                laterList.at(-1)?.contact.birth_month ??
                  soonList.at(-1)?.contact.birth_month ??
                  today.month,
                laterList.at(-1)?.contact.birth_day ??
                  soonList.at(-1)?.contact.birth_day ??
                  today.day,
              )}
            </span>
            <span>{withDates.length} birthdays</span>
          </div>
        </>
      )}

      {showForm && (
        <AddContactDialog onClose={() => setShowForm(false)} onSaved={(msg) => setToast(msg)} />
      )}
      {confirmDelete && (
        <ConfirmDialog
          target={confirmDelete}
          onClose={() => setConfirmDelete(null)}
          onConfirm={(close) => removeContact(confirmDelete, close)}
        />
      )}
      {toast && <Toast message={toast} />}
    </>
  );
}
