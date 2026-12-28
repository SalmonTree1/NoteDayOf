import { useEffect, useState, type FormEvent } from "react";
import { api } from "../lib/api";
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
  };
  devMode: boolean;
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
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);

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

  const publicUrl = `${window.location.origin}/u/${encodeURIComponent(slug)}`;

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
              <p className="mt-0.5 text-[11px] text-faint">Used to determine when birthdays start.</p>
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

        <Section label="02 / Your birthday link">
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
