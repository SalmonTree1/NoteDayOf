import { api } from "../lib/api";
import { useEffect, useState, type FormEvent } from "react";
import { Input } from "../components/ui/input";
import { Select, SelectItem } from "../components/ui/select";
import { Button } from "../components/ui/button";
import { YearSelect } from "../components/ui/year-select";
import { PixelTitle } from "../components/ui/pixel-title";
import { MONTHS, MONTH_NUMBERS } from "../lib/dates";

export function PublicLinkPage({ slug }: { slug: string }) {
  const [form, setForm] = useState({ name: "", month: "", day: "", year: "", wishlist: "", website: "" });
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const [valid, setValid] = useState<boolean | null>(null);

  useEffect(() => {
    api(`/public/${encodeURIComponent(slug)}`)
      .then((r) => setValid(r.ok))
      .catch(() => setValid(false));
  }, [slug]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setStatus("sending");
    setError("");
    try {
      const res = await api(`/public/${encodeURIComponent(slug)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          birth_month: Number(form.month),
          birth_day: Number(form.day),
          birth_year: form.year ? Number(form.year) : null,
          wishlist: form.wishlist.trim(),
          website: form.website,
        }),
      });
      const data = await res.json<{ error?: string }>().catch(() => ({ error: undefined }));
      if (!res.ok) throw new Error(data.error ?? "Could not send");
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send");
      setStatus("idle");
    }
  }

  if (valid === false) {
    return (
      <>
        <p className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">/u/{slug}</p>
        <PixelTitle text="Link not found" />
        <p className="mt-2 text-[13px] text-muted sm:text-[14px]">This birthday link is no longer active.</p>
      </>
    );
  }

  if (valid === null) {
    return <p className="mt-6 font-mono text-[11px] text-faint sm:text-[12px]">Checking link...</p>;
  }

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">/u/{slug}</p>
      <PixelTitle text="Share your birthday" />
      <p className="mt-2 text-[13px] text-muted sm:text-[14px]">
        No account or birth year needed.
      </p>

      {status === "done" ? (
        <p className="mt-6 border-t border-line pt-3 font-mono text-[11px] text-ink sm:text-[12px]">
          Sent. Only they can see what you share.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4 border-t border-line pt-5">
          <div>
            <label className="block text-[12px] text-ink sm:text-[13px]">Your name</label>
            <div className="mt-1.5">
              <Input
                placeholder="e.g. Maya Chen"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] text-ink sm:text-[13px]">Birthday</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <Select value={form.month} onValueChange={(month) => setForm({ ...form, month })} placeholder="Month">
                {MONTH_NUMBERS.map((num, i) => (
                  <SelectItem key={num} value={num}>{MONTHS[i]}</SelectItem>
                ))}
              </Select>
              <Input
                placeholder="Day"
                type="number"
                min={1}
                max={31}
                value={form.day}
                onChange={(e) => setForm({ ...form, day: e.target.value })}
                required
              />
            </div>
            <p className="mt-1 font-mono text-[11px] text-faint">Month and day only.</p>
          </div>
          <div>
            <label className="block text-[12px] text-ink sm:text-[13px]">
              Favorite things / Wishlist <span className="font-mono text-[11px] text-faint">Optional</span>
            </label>
            <textarea
              value={form.wishlist}
              onChange={(e) => setForm({ ...form, wishlist: e.target.value })}
              rows={3}
              placeholder="Coffee, ceramics, bookshop..."
              className="mt-1.5 w-full rounded-md bg-field p-3 text-[12px] text-ink placeholder:text-faint focus-visible:outline-1 focus-visible:outline-muted sm:text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] text-ink sm:text-[13px]">
              Birth year <span className="font-mono text-[11px] text-faint">Optional</span>
            </label>
            <div className="mt-1.5 max-w-[200px]">
              <YearSelect value={form.year} onChange={(year) => setForm({ ...form, year })} />
            </div>
          </div>
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={form.website}
            onChange={(e) => setForm({ ...form, website: e.target.value })}
            className="hidden"
            aria-hidden="true"
          />
          {error && <p className="font-mono text-[11px] text-danger sm:text-[12px]">{error}</p>}
          <Button type="submit" size="sm" disabled={status === "sending" || !form.month}>
            {status === "sending" ? "Sending..." : "Send birthday →"}
          </Button>
        </form>
      )}
    </>
  );
}
