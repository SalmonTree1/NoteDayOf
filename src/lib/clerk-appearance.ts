// Clerk appearance variables reference our CSS tokens by name, so toggling
// document.documentElement.dataset.theme updates Clerk's UI live with no duplicate hex values.
export const clerkAppearance = {
  variables: {
    colorPrimary: "var(--accent)",
    colorPrimaryForeground: "var(--on-accent)",
    colorDanger: "var(--danger)",
    colorForeground: "var(--ink)",
    colorNeutral: "var(--ink)",
    colorMuted: "var(--field)",
    colorMutedForeground: "var(--muted)",
    colorBackground: "var(--panel)",
    colorInput: "var(--field)",
    colorInputForeground: "var(--ink)",
    colorBorder: "var(--line)",
    colorRing: "var(--ring)",
    colorModalBackdrop: "var(--overlay)",
    fontFamily: "var(--font-geist-sans)",
    fontFamilyButtons: "var(--font-geist-sans)",
    fontFamilyMono: "var(--font-geist-mono)",
    borderRadius: "0.5rem",
  },
};
