import { useEffect, useState, type FormEvent } from "react";
import { api, API_BASE } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { PixelTitle } from "../components/ui/pixel-title";
import { Select, SelectItem } from "../components/ui/select";

type Me = {
  user: {
    id: string;
    email: string | null;
    slug: string;
    timezone: string;
    leap_day_rule: "feb28" | "mar1";
    ics_token: string;
  };
  devMode: boolean;
};

type ReminderLog = {
  id: number;
  contact_id: number;
  contact_name: string | null;
  year: number;
  offset_days: number;
  status: "pending" | "sent" | "failed";
  error: string | null;
  sent_at: string;
};

type ReminderStatus = {
  logs: ReminderLog[];
  summary: { sent: number; failed: number; pending: number };
};

const TIMEZONES = Intl.supportedValuesOf("timeZone");

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <div className="border-b border-line pb-2">
        <span className="font-mono text-[11px] tracking-wider text-faint sm:text-[12px]">{label}</span>
      </div>
      <div className="pt-3">{children}</div>
    </section>
  );
}

export function SettingsPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [timezone, setTimezone] = useState("UTC");
  const [leapRule, setLeapRule] = useState<"feb28" | "mar1">("feb28");
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState<ReminderStatus | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [rotating, setRotating] = useState(false);

  async function loadStatus() {
    const res = await api("/api/settings/reminders").catch(() => null);
    if (res?.ok) setStatus(await res.json<ReminderStatus>());
  }

  useEffect(() => {
    api("/api/me")
      .then((r) => (r.ok ? r.json<Me>() : null))
      .then((d) => {
        if (!d) return;
        setMe(d);
        setTimezone(d.user.timezone);
        setLeapRule(d.user.leap_day_rule);
        setSlug(d.user.slug);
      })
      .catch(() => setError("Could not load settings"));
    loadStatus();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await api("/api/me/settings", {
        method: "PATCH",
        body: JSON.stringify({ timezone, leap_day_rule: leapRule, ...(slug !== me?.user.slug ? { slug } : {}) }),
      });
      const data = await res.json<{ error?: string }>().catch(() => ({ error: undefined }));
      if (!res.ok) throw new Error(data.error ?? "Could not save");
      // Lock in the user's explicit timezone choice (including UTC) against first-load sync.
      localStorage.setItem("notedayof-tz-init", "1");
      setToast("Settings saved");
      const refreshed = await api("/api/me").then((r) => (r.ok ? r.json<Me>() : null));
      if (refreshed) {
        setMe(refreshed);
        setSlug(refreshed.user.slug);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function copyIcs(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setToast("Calendar link copied");
    } catch {
      setToast("Could not copy link");
    }
  }

  async function rotateToken() {
    if (rotating) return;
    setRotating(true);
    try {
      const res = await api("/api/settings/ics-token/rotate", { method: "POST" });
      const data = await res.json<{ token?: string; error?: string }>().catch(() => ({ token: undefined, error: undefined }));
      if (!res.ok || !data.token) {
        setToast(data.error ?? "Could not reset link");
        return;
      }
      setMe((prev) => prev ? { ...prev, user: { ...prev.user, ics_token: data.token! } } : prev);
      setToast("Old calendar link revoked");
    } catch {
      setToast("Could not reset link");
    } finally {
      setRotating(false);
    }
  }

  async function sendTestReminder() {
    if (testing) return;
    setTesting(true);
    try {
      const res = await api("/api/settings/test-reminder", { method: "POST" });
      const data = await res.json<{ error?: string }>().catch(() => ({ error: undefined }));
      setToast(res.ok ? "Test email sent" : (data.error ?? "Could not send test email"));
    } catch {
      setToast("Could not send test email");
    } finally {
      setTesting(false);
    }
  }

  const publicUrl = `${window.location.origin}/u/${encodeURIComponent(slug)}`;
  const icsUrl = me?.user.ics_token ? `${API_BASE}/api/calendar/${me.user.ics_token}.ics` : "";

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">
        Your preferences
      </p>
      <PixelTitle text="Settings & Sync" />
      <p className="mt-2 text-[13px] text-muted sm:text-[14px]">
        Set how dates are handled and where they show up.
      </p>

      <form onSubmit={save}>
        <Section label="01 / Date preferences">
          <div className="space-y-4">
            <div>
              <p className="text-[12px] text-ink sm:text-[13px]">Timezone</p>
              <p className="mt-0.5 text-[11px] text-faint">Used to determine when birthdays start and when 8:00 AM alerts fire.</p>
              <div className="mt-2">
                <Select value={timezone} onValueChange={setTimezone} placeholder="Timezone">
                  {TIMEZONES.map((tz) => (
                    <SelectItem key={tz} value={tz}>{tz}</SelectItem>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <p className="text-[12px] text-ink sm:text-[13px]">Feb 29 rule</p>
              <p className="mt-0.5 text-[11px] text-faint">In years without a February 29.</p>
              <div className="mt-2 flex gap-2">
                {(["feb28", "mar1"] as const).map((rule) => (
                  <button
                    key={rule}
                    type="button"
                    onClick={() => setLeapRule(rule)}
                    className={`rounded-full px-3 py-1 font-mono text-[11px] transition hover:scale-[1.04] ${
                      leapRule === rule ? "bg-pill text-ink" : "bg-field text-faint hover:text-ink"
                    }`}
                  >
                    {rule === "feb28" ? "Feb 28" : "Mar 1"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Section>

        <Section label="02 / Calendar sync">
          <p className="text-[12px] text-ink sm:text-[13px]">Private .ics subscription</p>
          <p className="mt-0.5 text-[11px] text-faint">
            Subscribe in Google Calendar, Apple Calendar, or Outlook. Anyone with this link can see the feed.
          </p>
          {icsUrl && (
            <>
              <p className="mt-2 font-mono text-[11px] text-faint">✓ Feed ready</p>
              <div className="mt-2 break-all rounded-md bg-field px-3 py-2 font-mono text-[11px] text-ink sm:text-[12px]">
                {icsUrl}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" onClick={() => copyIcs(icsUrl)}>Copy link</Button>
                <Button type="button" variant="ghost" size="sm" disabled={rotating} onClick={rotateToken}>
                  {rotating ? "Resetting..." : "Reset link"}
                </Button>
              </div>
            </>
          )}
        </Section>

        <Section label="03 / Reminder delivery">
          <p className="text-[12px] text-ink sm:text-[13px]">Email alerts at 8:00 AM</p>
          <p className="mt-0.5 text-[11px] text-faint">
            14 days before, 3 days before, and on the birthday.
            {me && !me.user.email ? " Add an email to your Clerk account to receive them." : ""}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" disabled={testing || !me?.user.email} onClick={sendTestReminder}>
              {testing ? "Sending..." : "Send test email"}
            </Button>
            {status && (
              <span className="font-mono text-[11px] text-faint">
                {status.summary.sent} sent · {status.summary.failed} failed · {status.summary.pending} pending
              </span>
            )}
          </div>
          {status && status.logs.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-line pt-2">
              {status.logs.slice(0, 8).map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-2 font-mono text-[11px]">
                  <span className="truncate text-muted">
                    {log.contact_name ?? `Contact #${log.contact_id}`} · {log.offset_days}d
                  </span>
                  <span className={log.status === "failed" ? "text-danger" : "text-faint"}>
                    {log.status}{log.error ? ` (${log.error.slice(0, 40)})` : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>

        <Section label="04 / Your birthday link">
          <p className="text-[12px] text-ink sm:text-[13px]">Personal link</p>
          <p className="mt-0.5 text-[11px] text-faint">
            3-24 lowercase letters, numbers or hyphens. Friends submit to your Pending inbox.
          </p>
          <div className="mt-2 flex items-center gap-2">
            <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="your-slug" />
            <Button type="button" size="sm" className="whitespace-nowrap shrink-0" onClick={async () => {
              try {
                await navigator.clipboard.writeText(publicUrl);
                setToast("Link copied");
              } catch {
                setToast("Could not copy link");
              }
            }}>
              Copy link
            </Button>
          </div>
          <p className="mt-1.5 truncate font-mono text-[11px] text-faint">{publicUrl}</p>
        </Section>

        {error && <p className="mt-4 font-mono text-[11px] text-danger sm:text-[12px]">{error}</p>}
        <div className="mt-6 flex items-center gap-3">
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving..." : "Save settings"}
          </Button>
          {me?.devMode && (
            <span className="font-mono text-[11px] text-faint">Local dev mode · auth off</span>
          )}
        </div>
      </form>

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
