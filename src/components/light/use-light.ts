"use client";

import { useSyncExternalStore } from "react";

import { readLight, SERVER_LIGHT, subscribeLight, type LightState } from "@/lib/light";

/** The light the page is in. The server's answer is mid-morning; the browser corrects it before it paints. */
export function useLight(): LightState {
  return useSyncExternalStore(subscribeLight, readLight, () => SERVER_LIGHT);
}
