import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { Button } from "../components/ui/button";
import { PixelTitle } from "../components/ui/pixel-title";

export function LinkPage() {
  const [copied, setCopied] = useState(false);
  const [slug, setSlug] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/me")
      .then((r) => (r.ok ? r.json<{ user: { slug: string } }>() : null))
      .then((d) => {
        if (d?.user.slug) setSlug(d.user.slug);
        else setError("Could not load your link");
      })
      .catch(() => setError("Could not load your link"));
  }, []);

  const url = slug ? `${window.location.origin}/u/${encodeURIComponent(slug)}` : "";

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">/link</p>
      <PixelTitle text="Birthday Link" />
      <p className="mt-2 text-[13px] text-muted sm:text-[14px]">
        Drop this in a group chat. Friends share their birthday without signing up.
      </p>

      <div className="mt-6 border-t border-line pt-3">
        {error ? (
          <p className="font-mono text-[11px] text-danger sm:text-[12px]">{error}</p>
        ) : (
          <>
            <p className="font-mono text-[11px] text-faint sm:text-[12px]">✓ Feed ready</p>
            <div className="mt-3 rounded-md bg-field px-3 py-2 font-mono text-[11px] text-ink sm:text-[12px]">
              {url || "Loading..."}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Button
                size="sm"
                disabled={!url}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {
                    setError("Could not copy link");
                  }
                }}
              >
                {copied ? "Copied" : "Copy link"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={!url}
                onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
              >
                Preview ↗
              </Button>
            </div>
          </>
        )}
        <p className="mt-6 border-t border-line pt-3 font-mono text-[11px] text-faint sm:text-[12px]">
          Submissions wait in your Pending Inbox. Bulk .csv / .ics import is Slice 5.
        </p>
      </div>
    </>
  );
}
