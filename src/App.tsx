import { useEffect, useState, type ReactNode } from "react";
import { ClerkProvider, SignInButton, UserButton, useAuth } from "@clerk/react";
import { Shell, Stub } from "./components/Shell";
import { Home } from "./components/Home";
import { PixelTitle } from "./components/ui/pixel-title";
import { Button } from "./components/ui/button";
import { ContactProfilePage } from "./pages/ContactProfilePage";
import { PendingPage } from "./pages/PendingPage";
import { PublicLinkPage } from "./pages/PublicLinkPage";
import { LinkPage } from "./pages/LinkPage";
import { SettingsPage } from "./pages/SettingsPage";
import { api, setTokenGetter } from "./lib/api";
import { navigate } from "./lib/nav";
import type { Theme } from "./lib/types";

const CLERK_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined;

function ClerkGate() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  useEffect(() => {
    setTokenGetter(getToken);
    return () => setTokenGetter(null);
  }, [getToken]);
  if (!isLoaded) {
    return <p className="p-8 font-mono text-[11px] text-faint">Loading...</p>;
  }
  return isSignedIn ? <AppContent accountSlot={<UserButton />} /> : <SignedOutView />;
}

function AppContent({ accountSlot }: { accountSlot?: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() =>
    localStorage.getItem("notedayof-theme") === "light" ? "light" : "dark",
  );
  document.documentElement.dataset.theme = theme;
  useEffect(() => {
    localStorage.setItem("notedayof-theme", theme);
  }, [theme]);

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
    }
    function onInternalLink(e: MouseEvent) {
      const a = (e.target as HTMLElement).closest("a[href]") as HTMLAnchorElement | null;
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank") return;
      const url = new URL(a.href);
      if (url.origin !== window.location.origin) return;
      e.preventDefault();
      navigate(url.pathname);
    }
    refreshCount();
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
  } else {
    content = <Home />;
  }

  return (
    <Shell
      path={path}
      publicLink={slug !== null}
      theme={theme}
      onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      inboxCount={inboxCount}
      accountSlot={accountSlot}
    >
      {content}
    </Shell>
  );
}

function SignedOutView() {
  return (
    <Shell theme="dark" onToggleTheme={() => {}} inboxCount={0}>
      <p className="font-mono text-[11px] uppercase tracking-wider text-faint sm:text-[12px]">
        Your people, remembered
      </p>
      <PixelTitle text="note day of" />
      <p className="mt-2 text-[13px] text-muted sm:text-[14px]">
        Sign in to keep birthdays, notes, and wishes in one quiet place.
      </p>
      <div className="mt-6">
        <SignInButton mode="modal">
          <Button size="sm">Sign in to continue →</Button>
        </SignInButton>
      </div>
    </Shell>
  );
}

export default function App() {
  if (!CLERK_KEY) {
    // Local development only. Production fails closed if Clerk keys are absent.
    return <AppContent />;
  }
  return (
    <ClerkProvider publishableKey={CLERK_KEY}>
      <ClerkGate />
    </ClerkProvider>
  );
}
