import { api } from "../lib/api";
import { useState, type FormEvent } from "react";
import type { TierRow } from "../lib/types";
import { Dialog, DialogHeader } from "./ui/dialog";
import { Input } from "./ui/input";
import { Button } from "./ui/button";

export function TierManagerDialog({
  tiers,
  onClose,
  onChanged,
}: {
  tiers: TierRow[];
  onClose: () => void;
  onChanged: (message: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function addTier(e: FormEvent) {
    e.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    setError("");
    try {
      const res = await api("/api/tiers", {
        method: "POST",
        body: JSON.stringify({ name: name.trim() }),
      });
      const data = await res.json<{ error?: string }>().catch(() => ({ error: undefined }));
      if (!res.ok) {
        setError(data.error ?? "Could not add tier");
        return;
      }
      setName("");
      await onChanged("Tier added");
    } catch {
      setError("Could not add tier");
    } finally {
      setBusy(false);
    }
  }

  async function deleteTier(tier: TierRow) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await api(`/api/tiers/${tier.id}`, { method: "DELETE" });
      const data = await res.json<{ error?: string }>().catch(() => ({ error: undefined }));
      if (!res.ok) {
        setError(data.error ?? "Could not delete tier");
        return;
      }
      await onChanged(`Deleted ${tier.name}`);
    } catch {
      setError("Could not delete tier");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog label="Manage tiers" size="sm" onClose={onClose}>
      {(close) => (
        <>
          <DialogHeader label="Manage tiers" onClose={close} />
          <div className="mt-3 max-h-52 space-y-1.5 overflow-y-auto">
            {tiers.map((tier) => (
              <div key={tier.id} className="flex items-center justify-between rounded-md bg-field px-3 py-1.5">
                <span className="text-[12px] text-ink sm:text-[13px]">{tier.name}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => deleteTier(tier)}
                  className="font-mono text-[11px] text-faint hover:text-danger disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={addTier} className="mt-3 space-y-2 border-t border-line pt-3">
            <Input
              placeholder="New tier name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              required
            />
            {error && <p className="font-mono text-[11px] text-danger sm:text-[12px]">{error}</p>}
            <Button type="submit" size="sm" disabled={busy || !name.trim()}>+ Add tier</Button>
          </form>
        </>
      )}
    </Dialog>
  );
}
