// Client-side navigation without a full page reload (no React Router needed).
export function navigate(path: string) {
  if (window.location.pathname === path) return;
  history.pushState({}, "", path);
  window.dispatchEvent(new Event("nav-changed"));
}
