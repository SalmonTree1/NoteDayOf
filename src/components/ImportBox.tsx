import { api } from "../lib/api";
import { useRef, useState, type DragEvent } from "react";
import { Button } from "./ui/button";

type PreviewItem = {
  line: number;
  status: "new" | "duplicate" | "invalid";
  name: string;
  reason?: string;
};

type Preview = {
  source: "csv" | "ics";
  total: number;
  summary: { new: number; duplicate: number; invalid: number };
  items: PreviewItem[];
};

export function ImportBox({ onToast }: { onToast: (message: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [pendingFile, setPendingFile] = useState<{ filename: string; content: string } | null>(null);

  async function inspect(file: File) {
    if (busy) return;
    setError("");
    setPreview(null);
    setPendingFile(null);
    if (!/\.(csv|ics)$/i.test(file.name)) {
      setError("Choose a .csv or .ics file");
      return;
    }
    if (file.size > 512_000) {
      setError("File too large (max 512 KB)");
      return;
    }
    setBusy(true);
    try {
      const content = await file.text();
      const res = await api("/api/contacts/import", {
        method: "POST",
        body: JSON.stringify({ filename: file.name, content, commit: false }),
      });
      const data = await res.json<Preview & { error?: string }>();
      if (!res.ok) {
        setError(data.error ?? "Could not read file");
        return;
      }
      setPendingFile({ filename: file.name, content });
      setPreview(data);
    } catch {
      setError("Could not read file");
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    if (busy || !pendingFile) return;
    setBusy(true);
    setError("");
    try {
      const res = await api("/api/contacts/import", {
        method: "POST",
        body: JSON.stringify({ ...pendingFile, commit: true }),
      });
      const data = await res.json<{ created?: number; error?: string }>();
      if (!res.ok) {
        setError(data.error ?? "Could not import contacts");
        return;
      }
      onToast(`Imported ${data.created ?? 0} contacts`);
      setPreview(null);
      setPendingFile(null);
    } catch {
      setError("Could not import contacts");
    } finally {
      setBusy(false);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) inspect(file);
  }

  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="text-[12px] text-ink sm:text-[13px]">Import birthdays</p>
      <p className="mt-0.5 text-[11px] text-faint">
        Drop a Google Contacts .csv or Apple Calendar .ics. Review before adding.
      </p>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`mt-2 flex flex-col items-center gap-2 rounded-md border border-dashed px-4 py-5 text-center transition ${
          dragging ? "border-accent bg-field" : "border-line bg-field/40"
        }`}
      >
        <p className="font-mono text-[11px] text-muted">Drop .csv or .ics here</p>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.ics"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) inspect(file);
            e.target.value = "";
          }}
        />
        <Button size="sm" disabled={busy} onClick={() => inputRef.current?.click()}>
          {busy ? "Reading..." : "Choose file"}
        </Button>
      </div>

      {error && <p className="mt-2 font-mono text-[11px] text-danger sm:text-[12px]">{error}</p>}

      {preview && (
        <div className="mt-3 rounded-md border border-line bg-panel p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-ink">
              {preview.summary.new} new · {preview.summary.duplicate} duplicate · {preview.summary.invalid} invalid
            </span>
            <span className="font-mono text-[10px] text-faint uppercase">{preview.source}</span>
          </div>
          <div className="mt-2 max-h-48 space-y-1 overflow-y-auto">
            {preview.items.map((item) => (
              <div key={item.line} className="flex items-start justify-between gap-2 font-mono text-[11px]">
                <span className="truncate text-muted">
                  {item.name}
                  {item.reason ? ` · ${item.reason}` : ""}
                </span>
                <span className={item.status === "new" ? "text-ink" : item.status === "duplicate" ? "text-faint" : "text-danger"}>
                  {item.status}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={busy || preview.summary.new === 0} onClick={commit}>
              {busy ? "Importing..." : `Import ${preview.summary.new} new`}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => { setPreview(null); setPendingFile(null); }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
