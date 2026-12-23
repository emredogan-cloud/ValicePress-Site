/**
 * Day and night. The site is lit by the visitor's clock: pale stone by day, the
 * same stone under a moon at night, and a switch for anyone who prefers one.
 *
 * WHERE THE STATE LIVES. On `<html data-light="day|night">`, because every colour
 * token is keyed on it (`src/app/light.css`). `LIGHT_SCRIPT` sets it while the
 * head is parsed, before anything is painted; this module changes it afterwards.
 * A choice made with the switch is kept in this browser only. Nothing is sent.
 *
 * THE HOUR. The home page's scene is lit for an hour between 7 and 22. The small
 * hours keep the late evening's moonlight, the early morning its sunrise. The same
 * hour decides day or night, so the scene and the page can never disagree.
 */

export type Light = "day" | "night";
/** "clock": no choice was made, follow the visitor's clock. */
export type LightChoice = Light | "clock";

export const LIGHT_KEY = "valice-light";
export const FIRST_HOUR = 7;
export const LAST_HOUR = 22;
/** 18:21, when the last warm light has gone from the scene's wall. */
export const NIGHTFALL = 18.35;
/** Hours below this belong to the night before. */
export const SMALL_HOURS_END = 5;
/** The hours a fixed choice is shown at: a mid-morning and a moonlit evening. */
export const CHOICE_HOUR: Record<Light, number> = { day: 10.4, night: 20.6 };

/** The scene's hour for a clock time given in decimal hours (0 to 24). */
export function sceneHour(clock: number): number {
  if (clock < SMALL_HOURS_END) return LAST_HOUR;
  return Math.min(LAST_HOUR, Math.max(FIRST_HOUR, clock));
}

export function lightAt(hour: number): Light {
  return hour > NIGHTFALL ? "night" : "day";
}

export function clockHour(now: Date = new Date()): number {
  return now.getHours() + now.getMinutes() / 60;
}

export function hourFor(choice: LightChoice, now: Date = new Date()): number {
  return choice === "clock" ? sceneHour(clockHour(now)) : CHOICE_HOUR[choice];
}

/** "9:05", from decimal hours. The 24-hour form, which needs no locale. */
export function formatHour(hour: number): string {
  const minutes = Math.round(hour * 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Runs in <head>, before the first paint. The same rule as `lightAt(hourFor(…))`,
 * written out because it must be one small string; `light.test.ts` runs both over
 * a whole day and fails if they ever differ.
 */
export const LIGHT_SCRIPT = `(function(){try{var c=null;try{c=localStorage.getItem("${LIGHT_KEY}")}catch(e){}if(c!=="day"&&c!=="night"){var n=new Date,h=n.getHours()+n.getMinutes()/60;c=h<${SMALL_HOURS_END}||h>${NIGHTFALL}?"night":"day"}document.documentElement.setAttribute("data-light",c)}catch(e){}})()`;

// ---------------------------------------------------------------------------
// The browser side: one small store
// ---------------------------------------------------------------------------

export interface LightState {
  /** What the visitor asked for with the switch; "clock" if nothing. */
  choice: LightChoice;
  /** The hour being shown. `data-light` is always `lightAt(hour)`. */
  hour: number;
  /** The scene's slider was moved: that hour stays until the switch or the clock is asked for. */
  byHand: boolean;
}

/** What the server renders, and React hydrates with, before the browser's clock is read. */
export const SERVER_LIGHT: LightState = { choice: "clock", hour: CHOICE_HOUR.day, byHand: false };

const listeners = new Set<() => void>();
let state: LightState | null = null;

function storedChoice(): LightChoice {
  try {
    const stored = window.localStorage.getItem(LIGHT_KEY);
    if (stored === "day" || stored === "night") return stored;
  } catch {
    // Storage is blocked: the clock.
  }
  return "clock";
}

function show(next: LightState) {
  document.documentElement.setAttribute("data-light", lightAt(next.hour));
  if (state && state.choice === next.choice && state.hour === next.hour && state.byHand === next.byHand) return;
  state = next;
  for (const listener of [...listeners]) listener();
}

export function readLight(): LightState {
  if (!state) {
    const choice = storedChoice();
    state = { choice, hour: hourFor(choice), byHand: false };
  }
  return state;
}

/** The scene's slider. Shows that hour, day or night with it, and remembers nothing. */
export function showHour(hour: number) {
  show({ choice: readLight().choice, hour, byHand: true });
}

/** The switch: remember the choice (or forget it, for "clock") and show it. */
export function chooseLight(choice: LightChoice) {
  try {
    if (choice === "clock") window.localStorage.removeItem(LIGHT_KEY);
    else window.localStorage.setItem(LIGHT_KEY, choice);
  } catch {
    // It still holds for this visit.
  }
  show({ choice, hour: hourFor(choice), byHand: false });
}

/** Time has passed. Called once a minute, and when the tab is looked at again. */
export function followClock() {
  const now = readLight();
  show(now.byHand || now.choice !== "clock" ? now : { ...now, hour: hourFor("clock") });
}

/** For `useSyncExternalStore`. Also hears a choice made in another tab. */
export function subscribeLight(listener: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== LIGHT_KEY && e.key !== null) return;
    const choice = storedChoice();
    show({ choice, hour: hourFor(choice), byHand: false });
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
