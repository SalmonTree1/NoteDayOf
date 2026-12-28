import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import type { Channel } from "../lib/links";
import type { Contact } from "../lib/types";
import { Button } from "./ui/button";
import { ButtonGroup } from "./ui/button-group";
import { InputGroup, InputGroupAddon, InputGroupButton } from "./ui/input-group";
import { Input } from "./ui/input";
import { Dialog, DialogHeader } from "./ui/dialog";
import { Select, SelectItem } from "./ui/select";
import { YearSelect } from "./ui/year-select";

type Idea = { id: number; title: string };
type Gift = { id: number; title: string; gifted_year: number | null };

export function Section({ label, right, children }: { label: string; right?: string; children: React.ReactNode }) {
  return (
    <section className="mt-6">
      <div className="flex items-center justify-between border-b border-line pb-2">
        <span className="font-mono text-[11px] tracking-wider text-faint sm:text-[12px]">{label}</span>
        {right && <span className="font-mono text-[11px] text-faint sm:text-[12px]">{right}</span>}
      </div>
      <div className="pt-3">{children}</div>
    </section>
  );
}

export function ChannelPicker({ value, onChange }: { value: Channel; onChange: (channel: Channel) => void }) {
  return (
    <ButtonGroup>
      {(["whatsapp", "telegram", "sms"] as Channel[]).map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={`rounded-full px-2.5 py-1 font-mono text-[11px] transition hover:scale-[1.04] ${
            value === c ? "bg-pill text-ink" : "bg-field text-faint hover:text-ink"
          }`}
        >
          {c}
        </button>
      ))}
    </ButtonGroup>
  );
}

export function GiftVault({
  contactId,
  ideas,
  gifts,
  onReload,
  onToast,
}: {
  contactId: number;
  ideas: Idea[];
  gifts: Gift[];
  onReload: () => Promise<void>;
  onToast: (message: string) => void;
}) {
  const [ideaTitle, setIdeaTitle] = useState("");
  const [giftTitle, setGiftTitle] = useState("");
  const [giftYear, setGiftYear] = useState("");
  const [busy, setBusy] = useState(false);

  async function addIdea(e: FormEvent) {
    e.preventDefault();
    if (busy || !ideaTitle.trim()) return;
    setBusy(true);
    try {
      const res = await api(`/contacts/${contactId}/ideas`, {
        method: "POST",
        body: JSON.stringify({ title: ideaTitle.trim() }),
      });
      if (res.ok) {
        setIdeaTitle("");
        onToast("Idea added");
        await onReload();
      } else onToast("Could not add idea");
    } catch {
      onToast("Could not add idea");
    } finally {
      setBusy(false);
    }
  }

  async function addGift(e: FormEvent) {
    e.preventDefault();
    if (busy || !giftTitle.trim()) return;
    setBusy(true);
    try {
      const res = await api(`/contacts/${contactId}/gifts`, {
        method: "POST",
        body: JSON.stringify({ title: giftTitle.trim(), gifted_year: giftYear ? Number(giftYear) : null }),
      });
      if (res.ok) {
        setGiftTitle("");
        setGiftYear("");
        onToast("Past gift added");
        await onReload();
      } else onToast("Could not add past gift");
    } catch {
      onToast("Could not add past gift");
    } finally {
      setBusy(false);
    }
  }

  async function deleteItem(kind: "ideas" | "gifts", itemId: number) {
    if (busy) return;
    setBusy(true);
    try {
      const res = await api(`/contacts/${kind}/${itemId}`, { method: "DELETE" });
      if (res.ok) await onReload();
      else onToast(`Could not delete ${kind === "ideas" ? "idea" : "gift"}`);
    } catch {
      onToast(`Could not delete ${kind === "ideas" ? "idea" : "gift"}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section label="04 / Gift Vault" right={`${ideas.length + gifts.length} items`}>
      <div className="space-y-1.5">
        {ideas.map((idea) => (
          <div key={idea.id} className="flex items-center justify-between border-b border-line/60 py-1.5">
            <span className="text-[12px] text-ink sm:text-[13px]">{idea.title}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => deleteItem("ideas", idea.id)}
              className="font-mono text-[11px] text-faint hover:text-danger disabled:opacity-50"
            >
              Delete
            </button>
          </div>
        ))}
        {gifts.map((gift) => (
          <div key={gift.id} className="flex items-center justify-between border-b border-line/60 py-1.5">
            <span className="text-[12px] text-ink sm:text-[13px]">
              {gift.title}{gift.gifted_year ? ` · ${gift.gifted_year}` : ""}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => deleteItem("gifts", gift.id)}
              className="font-mono text-[11px] text-faint hover:text-danger disabled:opacity-50"
            >
              Delete
            </button>
          </div>
        ))}
      </div>
      <form onSubmit={addIdea} className="mt-3">
        <InputGroup>
          <Input
            placeholder="Add idea"
            value={ideaTitle}
            onChange={(e) => setIdeaTitle(e.target.value)}
            className="h-9 min-w-0 flex-1 border-0 bg-transparent focus-visible:outline-none"
          />
          <InputGroupButton type="submit" disabled={busy}>+ Idea</InputGroupButton>
        </InputGroup>
      </form>
      <form onSubmit={addGift} className="mt-2">
        <InputGroup>
          <Input
            placeholder="Past gift"
            value={giftTitle}
            onChange={(e) => setGiftTitle(e.target.value)}
            className="h-9 min-w-0 flex-1 border-0 bg-transparent focus-visible:outline-none"
          />
          <InputGroupAddon className="border-l border-line">Year</InputGroupAddon>
          <div className="w-36 shrink-0 border-l border-line [&_button]:rounded-none [&_input]:h-9 [&_input]:rounded-none">
            <YearSelect value={giftYear} onChange={setGiftYear} placeholder="Year" />
          </div>
          <InputGroupButton type="submit" disabled={busy} className="border-l border-line">+ Gift</InputGroupButton>
        </InputGroup>
      </form>
    </Section>
  );
}

export function EditContactDialog({
  contact,
  tiers,
  onClose,
  onSave,
}: {
  contact: Contact & { phone: string; telegram: string; preferred_channel: Channel };
  tiers: string[];
  onClose: () => void;
  onSave: (body: Record<string, unknown>, close: () => void) => void;
}) {
  const [form, setForm] = useState({
    name: contact.name,
    phone: contact.phone ?? "",
    telegram: contact.telegram ?? "",
    tier: contact.tier,
  });
  const tierOptions = tiers.some((t) => t.toLowerCase() === form.tier.toLowerCase())
    ? tiers
    : [form.tier, ...tiers];

  return (
    <Dialog label="Edit contact" size="md" onClose={onClose}>
      {(close) => (
        <>
          <DialogHeader label="Edit contact" onClose={close} />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSave(form, close);
            }}
            className="mt-4 space-y-2.5"
          >
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name" required />
            <Select
              value={form.tier}
              onValueChange={(tier) => setForm({ ...form, tier })}
              placeholder="Tier"
            >
              {tierOptions.map((tier) => (
                <SelectItem key={tier} value={tier}>{tier}</SelectItem>
              ))}
            </Select>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone (for WhatsApp / SMS)" />
            <Input value={form.telegram} onChange={(e) => setForm({ ...form, telegram: e.target.value })} placeholder="Telegram handle" />
            <div className="flex items-center gap-2 pt-0.5">
              <Button type="submit" size="sm">Save</Button>
            </div>
          </form>
        </>
      )}
    </Dialog>
  );
}
