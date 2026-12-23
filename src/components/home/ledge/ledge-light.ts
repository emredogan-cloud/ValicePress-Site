/**
 * What the light on the wall is, hour by hour. Pure numbers, no browser: the
 * scene, the poster builder and the tests all read this one table.
 */

/** Hour, sun colour, sun power, sky colour, sky power, candle, haze. */
const HOURS: ReadonlyArray<readonly [number, string, number, string, number, number, number]> = [
  [7, "#FFB877", 3.3, "#BCC2CC", 0.86, 0.25, 0.1],
  [8.6, "#FFDDAE", 4.7, "#D6DAD9", 1.06, 0, 0.085],
  [12.5, "#FFF4DE", 5.4, "#E0E3DE", 1.16, 0, 0.06],
  [16, "#FFD592", 5.1, "#DEDACF", 1.0, 0, 0.085],
  [17.8, "#FF9650", 4.2, "#9A98AE", 0.48, 0.3, 0.13],
  [18.8, "#E0667A", 1.5, "#59658A", 0.24, 0.8, 0.1],
  [20, "#86AAEC", 1.0, "#465781", 0.18, 1.1, 0.1],
  [22, "#86AAEC", 0.8, "#3A4A74", 0.14, 1.2, 0.09],
];

export type Rgb = [number, number, number];

export interface Sky {
  /** Linear RGB times power: what comes through the window. */
  sun: Rgb;
  /** Linear RGB times power: the even light of the room. */
  sky: Rgb;
  candle: number;
  haze: number;
}

function linear(hex: string): Rgb {
  const part = (at: number) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [part(1), part(3), part(5)];
}

export function skyAt(hour: number): Sky {
  let i = 0;
  while (i < HOURS.length - 2 && hour > HOURS[i + 1][0]) i++;
  const a = HOURS[i];
  const b = HOURS[i + 1];
  const t = Math.min(1, Math.max(0, (hour - a[0]) / (b[0] - a[0])));
  const mix = (x: number, y: number) => x + (y - x) * t;
  const [sunA, sunB, skyA, skyB] = [linear(a[1]), linear(b[1]), linear(a[3]), linear(b[3])];
  return {
    sun: sunA.map((v, k) => mix(v * a[2], sunB[k] * b[2])) as Rgb,
    sky: skyA.map((v, k) => mix(v * a[4], skyB[k] * b[4])) as Rgb,
    candle: mix(a[5], b[5]),
    haze: mix(a[6], b[6]),
  };
}

/**
 * Where the middle of the window's light falls on the wall, in scene units
 * (100 mm; the origin is the middle of the picture). It crosses the room from
 * right to left as the day goes on, and is lowest at noon, when the sun is high.
 */
export function windowPath(hour: number): [number, number] {
  const u = Math.min(1, Math.max(0, (hour - 7) / 12));
  return [2.7 - 1.5 * u, 0.95 - 6 * u * (1 - u)];
}

// ---------------------------------------------------------------------------
// The page's ground
// ---------------------------------------------------------------------------

const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `--vp-ink`, day and night. */
const DAY_INK: Rgb = [27, 35, 32];
/** Lime wash: what the stone is lightened with by day. */
const LIME: Rgb = [243, 242, 234];

/**
 * The ground of the whole page, from the colour the stone has at this hour (0 to
 * 255, read off the painted wall). At night it is that stone. By day it is washed
 * with lime, further if the hour is dark, until text on it stands at 8:1.
 */
export function groundFor(stone: Rgb, light: "day" | "night"): Rgb {
  if (light === "night") return stone.map(Math.round) as Rgb;
  for (let keep = 0.52; ; keep -= 0.06) {
    const mixed = stone.map((v, k) => Math.round(v * keep + LIME[k] * (1 - keep))) as Rgb;
    if (keep <= 0.06 || contrast(mixed, DAY_INK) >= 8) return mixed;
  }
}
