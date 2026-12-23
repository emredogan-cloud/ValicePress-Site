/**
 * The sign-in dialog, the account menu and the profile window are Clerk's own
 * components. They are handed the page's tokens (`src/app/light.css`), so they are
 * in the same light as the page they open over.
 *
 * Clerk accepts CSS variables as colours and derives its shades with `color-mix()`.
 */
const token = (name: string) => `rgb(var(--vp-${name}))`;

export const CLERK_APPEARANCE = {
  variables: {
    colorPrimary: token("glow"),
    colorPrimaryForeground: token("on-glow"),
    colorBackground: token("panel"),
    colorForeground: token("ink"),
    colorMutedForeground: token("ink-soft"),
    colorMuted: token("surface"),
    colorNeutral: token("ink"),
    colorInput: token("panel-hi"),
    colorInputForeground: token("ink"),
    borderRadius: "0.35rem",
    fontFamily: "var(--font-text), ui-sans-serif, system-ui, sans-serif",
  },
};
