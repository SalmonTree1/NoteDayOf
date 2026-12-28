import { api } from "../lib/api";
import { useEffect, useState } from "react";
import { Button } from "../components/ui/button";
import { PixelTitle } from "../components/ui/pixel-title";
import { Dialog, DialogHeader } from "../components/ui/dialog";
import { shortDate } from "../lib/dates";
import type { Contact } from "../lib/types";

type Pending = {
  id: number;
  name: string;
  birth_month: number;
  birth_day: number;
  birth_year: number | null;
  wishlist: string;
  created_at: string;
};

export function PendingPage() {
  const [pending, setPending] = useState<Pending[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [mergeTarget, setMergeTarget] = useState<Pending | null>(null);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [queue, list] = await Promise.all([
        api("/pending").then((r) => (r.ok ? r.json<{ pending: Pending[] }>() : null)),
        api("/contacts").then((r) => (r.ok ? r.json<{ contacts: Contact[] }>() : null)),
      ]);
      setPending(queue?.pending ?? []);
      setContacts(list?.contacts ?? []);
    } catch {
      setToast("Could not load pending inbox");
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  async function approve(entry: Pending) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api(`/pending/${entry.id}/approve`, { method: "POST" });
      setToast(res.ok ? `Added ${entry.name}` : "Could not approve");
      await load();
      window.dispatchEvent(new Event("pending-changed"));
    } catch {
      setToast("Could not approve");
    } finally {
      setBusy(false);
    }
  }

  async function merge(entry: Pending, contactId: number, close: () => void) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api(`/pending/${entry.id}/merge`, {
        method: "POST",
        body: JSON.stringify({ contact_id: contactId }),
      });
      const data = await res.json<{ error?: string }>().catch(() => ({ error: undefined }));
      setToast(res.ok ? `Merged ${entry.name}` : (data.error ?? "Could not merge"));
      if (res.ok) close();
      await load();
      window.dispatchEvent(new Event("pending-changed"));
    } catch {
      setToast("Could not merge");
    } finally {
      setBusy(false);
    }
  }

  async function dismiss(entry: Pending) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api(`/pending/${entry.id}`, { method: "DELETE" });
      setToast(res.ok ? `Dismissed ${entry.name}` : "Could not dismiss");
      await load();
      window.dispatchEvent(new Event("pending-changed"));
    } catch {
      setToast("Could not dismiss");
    } finally {
      setBusy(false);
    }
  }

  function duplicateOf(entry: Pending): Contact | undefined {
    return contacts.find(
      (c) => c.birth_month === entry.birth_month && c.birth_day === entry.birth_day,
    );
  }

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">/pending</p>
      <PixelTitle text="Pending Inbox" />
      <p className="mt-2 text-[13px] text-muted sm:text-[14px]">
        Review shared birthdays before adding them to your tracker.
      </p>

      <div className="mt-6 flex items-center justify-between border-b border-line pb-2">
        <span className="font-mono text-[11px] tracking-wider text-faint sm:text-[12px]">01 / Needs review</span>
        <span className="font-mono text-[11px] text-faint sm:text-[12px]">{pending.length} pending</span>
      </div>

      {pending.length === 0 && (
        <p className="py-4 text-[12px] text-faint sm:text-[13px]">Nothing waiting for review.</p>
      )}

      {pending.map((entry) => {
        const duplicate = duplicateOf(entry);
        return (
          <div key={entry.id} className="border-b border-line/60 py-2.5 transition-colors hover:bg-[var(--row-hover)]">
            <div className="flex items-start gap-4">
              <div className="w-12 shrink-0 font-mono text-[11px] leading-4 text-faint sm:text-[12px]">
                {shortDate(entry.birth_month, entry.birth_day)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium sm:text-[16px]">{entry.name}</div>
                <div className="mt-0.5 break-words text-[12px] text-muted sm:text-[13px]">
                  Birthday link{entry.wishlist ? ` · ${entry.wishlist.slice(0, 120)}` : ""}
                </div>
                <div className="mt-0.5 text-[11px] text-faint">
                  {duplicate
                    ? `Possible duplicate: ${duplicate.name} already has this birthday.`
                    : "No matching contact found."}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button size="sm" disabled={busy} onClick={() => approve(entry)}>Approve</Button>
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => setMergeTarget(entry)}>Merge</Button>
                  <Button variant="ghost" size="sm" disabled={busy} className="hover:text-danger" onClick={() => dismiss(entry)}>
                    Dismiss
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {mergeTarget && (
        <Dialog label="Merge contact" size="sm" onClose={() => setMergeTarget(null)}>
          {(close) => (
            <>
              <DialogHeader label="Merge into" onClose={close} />
              <p className="mt-2 text-[12px] text-muted sm:text-[13px]">
                Keeps {mergeTarget.name}&apos;s wishlist and the existing contact&apos;s tags and gifts.
              </p>
              <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto">
                {contacts.length === 0 && (
                  <p className="py-2 text-[12px] text-faint">No contacts yet — Approve instead.</p>
                )}
                {contacts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={busy}
                    onClick={() => merge(mergeTarget, c.id, close)}
                    className="flex w-full items-center justify-between rounded-md bg-field px-3 py-2 text-left text-[12px] text-ink transition hover:bg-pill disabled:opacity-50 sm:text-[13px]"
                  >
                    <span>{c.name}</span>
                    <span className="font-mono text-[11px] text-faint">{shortDate(c.birth_month, c.birth_day)}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </Dialog>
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
