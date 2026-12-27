const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

let getToken: (() => Promise<string | null>) | null = null;

// AuthBridge registers Clerk's getToken() inside <ClerkProvider>.
export function setTokenGetter(fn: (() => Promise<string | null>) | null) {
  getToken = fn;
}

// Single fetch wrapper: attaches Authorization on every private/public API call.
export async function api(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const token = getToken ? await getToken() : null;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return fetch(`${API_BASE}${path}`, { ...init, headers });
}
