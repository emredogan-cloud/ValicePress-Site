"use client";

import { Moon, Sun } from "lucide-react";
import { useId } from "react";

import { chooseLight, lightAt, type LightChoice as Choice } from "@/lib/light";

import { useLight } from "./use-light";

/**
 * The header's switch: one press turns the page to the other light and keeps it.
 *
 * Both signs are in the markup and the page's own light shows one (`night:`), so
 * the right one is there at the first paint, before React knows the hour.
 * `data-light-control` hides it on pages that are always dark.
 */
export function LightToggle({ className = "" }: { className?: string }) {
  const night = lightAt(useLight().hour) === "night";
  return (
    <button
      type="button"
      data-light-control
      onClick={() => chooseLight(night ? "day" : "night")}
      aria-label={night ? "Switch to daylight" : "Switch to night"}
      className={className}
    >
      <Moon aria-hidden className="h-5 w-5 night:hidden" />
      <Sun aria-hidden className="hidden h-5 w-5 night:block" />
    </button>
  );
}

const CHOICES: ReadonlyArray<readonly [Choice, string]> = [
  ["day", "Day"],
  ["night", "Night"],
  ["clock", "My clock"],
];

/** All three answers, for the footer and the menu. */
export function LightChoice({ className = "" }: { className?: string }) {
  const { choice, byHand } = useLight();
  const name = useId();
  return (
    <fieldset data-light-control className={className}>
      <legend className="mb-2 text-fg-soft">Light on this site</legend>
      <div className="inline-flex overflow-hidden rounded-[3px_3px_12px_3px] border border-ink/25">
        {CHOICES.map(([value, label]) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center border-ink/25 px-4 transition-colors not-first:border-l hover:bg-ink/10 has-checked:bg-ink has-checked:text-on-ink has-focus-visible:outline-[3px] has-focus-visible:-outline-offset-4 has-focus-visible:outline-glow"
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={!byHand && choice === value}
              onChange={() => chooseLight(value)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
