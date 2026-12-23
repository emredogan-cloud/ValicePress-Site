import { createContext, Script } from "node:vm";

import { EARLY_STILL_SCRIPT } from "./early-still";

const run = new Script(EARLY_STILL_SCRIPT);

/** For tests: what the head's script asks for on this page, for a browser that has `stored` its choice of light. */
export function askedEarly(pathname: string, stored: "day" | "night", tall = false): Record<string, string>[] {
  const root: Record<string, string> = {};
  const links: Record<string, string>[] = [];
  run.runInContext(
    createContext({
      location: { pathname },
      localStorage: { getItem: () => stored },
      matchMedia: () => ({ matches: tall }),
      document: {
        documentElement: { setAttribute: (k: string, v: string) => (root[k] = v), getAttribute: (k: string) => root[k] ?? null },
        createElement: () => ({}),
        head: { appendChild: (link: Record<string, string>) => links.push(link) },
      },
    }),
  );
  return links;
}
