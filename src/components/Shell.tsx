import type { ReactNode } from "react";
import type { Theme } from "../lib/types";
import { ThemeToggler } from "./ui/theme-toggler";
import { FlickeringGrid } from "./ui/flickering-grid";
import { PixelTitle } from "./ui/pixel-title";

export function Shell({
  children,
  publicLink = false,
  signedOut = false,
  theme,
  onToggleTheme,
  inboxCount = 0,
  accountSlot,
  path,
}: {
  children: ReactNode;
  publicLink?: boolean;
  signedOut?: boolean;
  theme: Theme;
  onToggleTheme: () => void;
  inboxCount?: number;
  accountSlot?: ReactNode;
  path?: string;
}) {
  const activePath = path ?? window.location.pathname;
  const linkClass = (active: boolean) =>
    active ? "text-ink" : "text-muted transition-colors hover:text-ink";

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="sticky top-0 z-40 border-b border-line bg-surface/80 backdrop-blur-md">
        <div className="mx-auto flex min-h-12 w-full max-w-[576px] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
          <a
            href="/"
            onClick={publicLink ? (e) => { e.preventDefault(); window.location.assign("/"); } : undefined}
            className="shrink-0 text-[14px] font-semibold tracking-tight sm:text-[16px]"
          >
            NoteDayOf
          </a>
          {publicLink ? (
            <span className="text-[12px] text-muted sm:text-[13px]">
              Birthday link
            </span>
          ) : signedOut ? (
            <ThemeToggler theme={theme} onToggle={onToggleTheme} />
          ) : (
            <nav className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-[11px] sm:gap-x-4 sm:text-[13px]">
              <a href="/" className={linkClass(activePath === "/")}>
                Up Next
              </a>
              <a href="/pending" className={linkClass(activePath === "/pending")}>
                Inbox <span className="font-mono text-faint">{String(inboxCount).padStart(2, "0")}</span>
              </a>
              <a href="/link" className={linkClass(activePath === "/link")}>
                Link
              </a>
              <a href="/settings" className={linkClass(activePath === "/settings")}>
                Settings
              </a>
              <ThemeToggler theme={theme} onToggle={onToggleTheme} />
              {accountSlot}
            </nav>
          )}
        </div>
      </header>

      <main className="animate-fade mx-auto w-full max-w-[576px] flex-1 px-4 pb-10 pt-7 sm:pt-8">
        {children}
      </main>

      <footer className="relative mt-8 h-[180px] w-full overflow-hidden border-t border-line">
        <FlickeringGrid />
        <div className="relative mx-auto flex w-full max-w-[576px] items-center justify-between px-4 py-3 text-[11px] text-faint sm:text-[12px]">
          <span>notedayof</span>
          <span className="font-mono">Dates worth keeping.</span>
        </div>
      </footer>
    </div>
  );
}

export function Stub({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">
        {eyebrow}
      </p>
      <PixelTitle text={title} />
      <p className="mt-2 text-[13px] text-muted sm:text-[14px]">{subtitle}</p>
      <p className="mt-6 border-t border-line pt-3 font-mono text-[11px] text-faint sm:text-[12px]">
        COMING SOON.
      </p>
    </>
  );
}
