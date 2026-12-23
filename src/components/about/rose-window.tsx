"use client";

import { useEffect, useRef } from "react";

import { EarlyPicture } from "@/components/media/early-picture";
import { whenQuiet } from "@/lib/when-quiet";

import { DRAWING, ROSE_SIZES, ROSE_WIDTHS, roseWindow } from "./rose-window-files";
import styles from "./rose-window.module.css";

/** The sheet, in millimetres: how wide it is, where it is found and where it comes to rest. `rose-window.module.css` begins at the same `FOUND`. */
const SHEET = 210;
const FOUND = 192;
const REST = 100;
/** Half the roll's thickness: it grows a little with the paper on it. */
const radius = (flat: number) => 6.4 + (SHEET - flat) / 120;

const saying = (flat: number) => {
  const open = Math.round((1 - flat / SHEET) * 100);
  return open <= 0 ? "The drawing covers the piece" : open >= 100 ? "The drawing is rolled up" : `Rolled back ${open}%`;
};

/**
 * The Rose Window from the Cathedral Suncatchers, hanging in its opening, under the sheet
 * of tracing paper it was drawn on. Once the page has settled the sheet rolls half way
 * back; from then on it follows the visitor's hand, or the arrow keys.
 *
 * Without JavaScript, or with reduced motion, it is found half rolled back.
 */
export function RoseWindow() {
  const stage = useRef<HTMLDivElement | null>(null);
  const drawing = useRef<HTMLImageElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  /** Where the hand wants it. */
  const ask = useRef<(flat: number) => void>(() => {});

  useEffect(() => {
    const box = stage.current;
    const roll = canvas.current;
    const pen = roll?.getContext("2d");
    if (!box || !roll || !pen) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let flat = calm ? REST : FOUND;
    let sheet: HTMLCanvasElement | null = null;
    let dots = 1;
    let frame = 0;

    /** The back of the sheet as it shows on the roll: mirrored, and drawn together towards the edges. */
    const draw = () => {
      box.style.setProperty("--c", flat.toFixed(2));
      if (!sheet) return;
      const r = radius(flat) * dots;
      const wide = Math.max(1, Math.round(r * 2));
      if (roll.width !== wide) roll.width = wide;
      else pen.clearRect(0, 0, wide, roll.height);
      for (let x = 0; x < wide; x++) {
        const at = (x + 0.5) / r - 1;
        const from = flat * dots + r * (Math.PI - Math.asin(Math.max(-1, Math.min(1, at))));
        if (from < sheet.width - 1) pen.drawImage(sheet, from, 0, Math.min(3, 1 / Math.sqrt(Math.max(0.1, 1 - at * at))), sheet.height, x, 0, 1, sheet.height);
      }
    };

    /** The drawing at the size it has on this screen, for the roll to take its lines from. */
    const trace = () => {
      const image = drawing.current;
      const { width } = box.getBoundingClientRect();
      if (!image?.complete || !image.naturalWidth || !width) return;
      dots = (width / 272) * Math.min(2, window.devicePixelRatio || 1);
      sheet = document.createElement("canvas");
      sheet.width = Math.round(SHEET * dots);
      sheet.height = Math.round(297 * dots);
      sheet.getContext("2d")?.drawImage(image, 0, 0, sheet.width, sheet.height);
      roll.height = sheet.height;
      draw();
    };

    let last = 0;
    const move = (next: (time: number, passed: number) => boolean) => {
      cancelAnimationFrame(frame);
      last = 0;
      const step = (time: number) => {
        const more = next(time, last ? Math.min(50, time - last) : 16);
        last = time;
        draw();
        frame = more ? requestAnimationFrame(step) : 0;
      };
      frame = requestAnimationFrame(step);
    };

    let touched = false;
    ask.current = (wanted) => {
      touched = true;
      if (calm) {
        flat = wanted;
        draw();
        return;
      }
      move((_, passed) => {
        flat += (wanted - flat) * (1 - Math.exp(-passed / 70));
        if (Math.abs(wanted - flat) > 0.06) return true;
        flat = wanted;
        return false;
      });
    };

    const image = drawing.current;
    image?.addEventListener("load", trace);
    const sized = new ResizeObserver(trace);
    sized.observe(box);

    const stop = whenQuiet(() => {
      if (calm || touched) return;
      let begun = 0;
      move((time) => {
        begun ||= time;
        const t = Math.min(1, (time - begun) / 1900);
        flat = FOUND + (REST - FOUND) * (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
        return t < 1;
      });
    });

    return () => {
      stop();
      sized.disconnect();
      image?.removeEventListener("load", trace);
      cancelAnimationFrame(frame);
      ask.current = () => {};
    };
  }, []);

  return (
    <div ref={stage} className={styles.stage}>
      <EarlyPicture src={DRAWING} type="image/svg+xml" />
      <noscript>
        <style>{`.${styles.stage}{--c:${REST}!important}`}</style>
      </noscript>
      {(["day", "night"] as const).map((light) => (
        <picture key={light} data-for={light}>
          <source type="image/avif" srcSet={roseWindow(light)} sizes={ROSE_SIZES} />
          <img
            src={`/images/about/rose-window-${light}-1120.webp`}
            alt="Rose Window, a round window piece with teal, amber and red panes, hanging in a stone opening. 3D render."
            width={ROSE_WIDTHS[3]}
            height={ROSE_WIDTHS[3]}
            loading="lazy"
            decoding="async"
            draggable={false}
            className={styles.window}
          />
        </picture>
      ))}
      <span aria-hidden className={styles.lift} />
      <div className={styles.sheet}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a drawing in lines */}
        <img ref={drawing} src={DRAWING} alt="The drawing of the same piece on tracing paper: circles, axes and measures, 168 by 176 millimetres." width={840} height={1188} draggable={false} />
      </div>
      <div aria-hidden className={styles.roll}>
        <canvas ref={canvas} width={1} height={1} />
      </div>
      <span aria-hidden data-at="top" className={styles.tape} />
      <span aria-hidden data-at="foot" className={styles.tape} />
      <input
        type="range"
        className={styles.hand}
        min={0}
        max={SHEET}
        step={1}
        defaultValue={REST}
        aria-label="Lay the drawing over the piece"
        aria-valuetext={saying(REST)}
        onInput={(event) => {
          const flat = Number(event.currentTarget.value);
          event.currentTarget.setAttribute("aria-valuetext", saying(flat));
          ask.current(flat);
        }}
      />
    </div>
  );
}
