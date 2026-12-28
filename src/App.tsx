import { useEffect, useState, type ReactNode } from "react";
import { ClerkProvider, SignInButton, UserButton, useAuth } from "@clerk/react";
import { Shell } from "./components/Shell";
import { Home } from "./components/Home";
import { PixelTitle } from "./components/ui/pixel-title";
import { Button } from "./components/ui/button";
import { ContactProfilePage } from "./pages/ContactProfilePage";
import { PendingPage } from "./pages/PendingPage";
import { PublicLinkPage } from "./pages/PublicLinkPage";
import { LinkPage } from "./pages/LinkPage";
import { SettingsPage } from "./pages/SettingsPage";
import { api, setTokenGetter } from "./lib/api";
import { clerkAppearance } from "./lib/clerk-appearance";
import { navigate } from "./lib/nav";
import type { Theme } from "./lib/types";

const CLERK_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

function useTheme() {
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem("notedayof-theme") === "light" ? "light" : "dark",
  );
  document.documentElement.dataset.theme = theme;
  useEffect(() => {
    localStorage.setItem("notedayof-theme", theme);
  }, [theme]);
  return { theme, toggle: () => setTheme(theme === "dark" ? "light" : "dark") };
}

// Brand-new accounts default to the browser's IANA zone once, so countdowns match the device.
// localStorage flag prevents overwriting an explicit UTC choice in Settings on later visits.
function syncDefaultTimezone() {
  if (localStorage.getItem("notedayof-tz-init")) return;
  api("/api/me")
    .then((r) => (r.ok ? r.json<{ user?: { timezone?: string } }>() : null))
    .then((d) => {
      if (d?.user?.timezone !== "UTC") {
        localStorage.setItem("notedayof-tz-init", "1");
        return;
      }
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!zone || zone === "UTC") {
        localStorage.setItem("notedayof-tz-init", "1");
        return;
      }
      return api("/api/me/settings", {
        method: "PATCH",
        body: JSON.stringify({ timezone: zone }),
      }).then(() => localStorage.setItem("notedayof-tz-init", "1"));
    })
    .catch(() => {});
}

function ClerkGate({ theme, onToggleTheme }: { theme: Theme; onToggleTheme: () => void }) {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const isPublicLink = window.location.pathname.startsWith("/u/");
  useEffect(() => {
    setTokenGetter(getToken);
    return () => setTokenGetter(null);
  }, [getToken]);
  // Public magic links must work without signing in, even when Clerk is configured.
  if (isPublicLink) return <AppContent theme={theme} onToggleTheme={onToggleTheme} />;
  if (!isLoaded) return <SignedOutView theme={theme} onToggleTheme={onToggleTheme} loading />;
  return isSignedIn ? (
    <AppContent theme={theme} onToggleTheme={onToggleTheme} accountSlot={<UserButton />} />
  ) : (
    <SignedOutView theme={theme} onToggleTheme={onToggleTheme} />
  );
}

function AppContent({
  theme,
  onToggleTheme,
  accountSlot,
}: {
  theme: Theme;
  onToggleTheme: () => void;
  accountSlot?: ReactNode;
}) {
  const [path, setPath] = useState(window.location.pathname);
  const [inboxCount, setInboxCount] = useState(0);
  useEffect(() => {
    function refreshCount() {
      api("/api/pending")
        .then((r) => (r.ok ? r.json<{ pending: unknown[] }>() : null))
        .then((d) => setInboxCount(d?.pending.length ?? 0))
        .catch(() => {});
    }
    function onPopState() {
      setPath(window.location.pathname);
      window.scrollTo(0, 0);
    }
    function onInternalLink(e: MouseEvent) {
      const a = (e.target as HTMLElement).closest("a[href]") as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href);
      if (url.origin !== window.location.origin) return;
      e.preventDefault();
      navigate(url.pathname);
    }
    if (!window.location.pathname.startsWith("/u/")) {
      refreshCount();
      syncDefaultTimezone();
    }
    window.addEventListener("popstate", onPopState);
    window.addEventListener("nav-changed", onPopState);
    document.addEventListener("click", onInternalLink);
    window.addEventListener("pending-changed", refreshCount);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("nav-changed", onPopState);
      document.removeEventListener("click", onInternalLink);
      window.removeEventListener("pending-changed", refreshCount);
    };
  }, []);
  const slug = path.startsWith("/u/") ? path.slice(3) : null;
  const contactId = path.startsWith("/contacts/") ? Number(path.slice("/contacts/".length)) : null;

  let content: ReactNode;
  if (slug) {
    content = <PublicLinkPage slug={slug} />;
  } else if (path === "/pending") {
    content = <PendingPage />;
  } else if (path === "/link") {
    content = <LinkPage />;
  } else if (path === "/settings") {
    content = <SettingsPage />;
  } else if (contactId !== null && Number.isInteger(contactId) && contactId > 0) {
    content = <ContactProfilePage id={contactId} />;
  } else if (path === "/") {
    content = <Home />;
  } else {
    content = (
      <>
        <PixelTitle text="Not found" />
        <p className="mt-2 text-[13px] text-muted sm:text-[14px]">That page doesn&apos;t exist.</p>
        <div className="mt-5">
          <Button size="sm" onClick={() => navigate("/")}>Back to Up Next</Button>
        </div>
      </>
    );
  }

  return (
    <Shell
      path={path}
      publicLink={slug !== null}
      theme={theme}
      onToggleTheme={onToggleTheme}
      inboxCount={inboxCount}
      accountSlot={accountSlot}
    >
      {content}
    </Shell>
  );
}

function SignedOutView({
  theme,
  onToggleTheme,
  loading = false,
}: {
  theme: Theme;
  onToggleTheme: () => void;
  loading?: boolean;
}) {
  return (
    <Shell theme={theme} onToggleTheme={onToggleTheme} signedOut inboxCount={0}>
      <p className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">
        Your people, remembered
      </p>
      <PixelTitle text="note day of" />
      <p className="mt-2 text-[13px] text-muted sm:text-[14px]">
        Sign in to keep birthdays, notes, and wishes in one quiet place.
      </p>
      {loading ? (
        <p className="mt-6 font-mono text-[11px] text-faint sm:text-[12px]">Checking session...</p>
      ) : (
        <div className="mt-6">
          <SignInButton mode="modal">
            <Button size="sm">Sign in to continue →</Button>
          </SignInButton>
        </div>
      )}
    </Shell>
  );
}

export default function App() {
  const { theme, toggle } = useTheme();
  if (!CLERK_KEY) {
    // Local development only. Production fails closed if Clerk keys are absent.
    return <AppContent theme={theme} onToggleTheme={toggle} />;
  }
  return (
    <ClerkProvider publishableKey={CLERK_KEY} appearance={clerkAppearance}>
      <ClerkGate theme={theme} onToggleTheme={toggle} />
    </ClerkProvider>
  );
}
