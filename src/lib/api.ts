export const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

let getToken: (() => Promise<string | null>) | null = null;

// AuthBridge registers Clerk's getToken() inside <ClerkProvider>.
export function setTokenGetter(fn: (() => Promise<string | null>) | null) {
  getToken = fn;
}

// Single fetch wrapper: attaches Authorization and ensures the /api prefix locally.
// Callers pass either "/api/contacts" or "/contacts"; Vite only proxies "/api".
export async function api(path: string, init: RequestInit = {}) {
  const urlPath = path.startsWith("/api/") ? path : `/api${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers(init.headers);
  const token = getToken ? await getToken() : null;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return fetch(`${API_BASE}${urlPath}`, { ...init, headers });
}
