"use client";

import { useState } from "react";

import { SECOND_BUTTON } from "@/components/book-detail/look";
import { trackEvent } from "@/lib/analytics";

/**
 * The press's film, for whoever asks for it: 86 seconds, without sound. Nothing of it is
 * fetched, and it takes no room on the page, until the button is pressed.
 */
export function PressFilm() {
  const [asked, setAsked] = useState(false);
  if (!asked)
    return (
      <button type="button" onClick={() => setAsked(true)} className={`${SECOND_BUTTON} cursor-pointer`}>
        Watch the film about the press
      </button>
    );
  return (
    <video
      ref={(film) => film?.focus({ preventScroll: true })}
      controls
      autoPlay
      muted
      playsInline
      poster="/video/valice-brand-film-poster.webp"
      aria-label="Film about Valice Press: its books, and the desk they are made on. No sound."
      onPlay={() => trackEvent("brand_film_play", { page: "about" })}
      className="block aspect-video w-full max-w-[52rem] rounded-[3px_3px_14px_3px] bg-black"
    >
      <source media="(min-width: 1440px)" src="/video/valice-brand-film-1080.mp4" type="video/mp4" />
      <source src="/video/valice-brand-film-720.mp4" type="video/mp4" />
    </video>
  );
}
