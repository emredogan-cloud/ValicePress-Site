"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";

import pull from "@/components/controls/pull.module.css";
import { CutPicture, sizesOf, type Lengths } from "@/components/studio/cut-picture";
import type { BookLeaf, OpenBookData } from "@/lib/open-book";
import { wantsLessData, whenQuiet } from "@/lib/when-quiet";

import styles from "./open-book.module.css";
import { poseAt, readAt, STRIPS, stopsOf } from "./page-turn";

/**
 * THE FIRST SCREEN OF A BOOK. The book stands on the studio's ledge and can be opened: by
 * the slider under it, by pulling a page over, by a press on either half, with the arrow
 * keys. What it opens at are its own pages, where they lie in the printed book, and at the
 * end its back cover.
 *
 * It is drawn by the browser itself (CSS in three dimensions): a leaf is cut into strips,
 * each turned a little further than the one before, so paper bends. There is no 3D code to
 * wait for, and with JavaScript off the closed book stands there.
 *
 * WHAT LOADS WHEN. The cover comes with the page. When the page has settled, the first two
 * pages follow and the cover lifts once, to say that it opens; the others come when somebody
 * reaches for the book. With reduced motion nothing moves by itself and pages change at once;
 * with data saver nothing is fetched before it is asked for.
 */

/** The width of the closed cover, as in the style sheet. */
const COVER: Lengths = [
  ["(min-width: 700px)", "min(30vw, 62svh)"],
  ["", "min(56vw, 30svh)"],
];
/** How a leaf comes to rest: a spring without a rebound. */
const PULL = 42;
const DAMP = 2 * Math.sqrt(PULL);
/** The cover lifts by itself: how far, and for how long, in ms. */
const LIFT = { to: 0.24, hold: 1150 };

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function pictureOf(leaf: BookLeaf | null, near: boolean): string {
  return leaf && near ? `image-set(url("${leaf.small}") type("image/avif"), url("${leaf.full}") type("image/webp"))` : "none";
}
const fullOf = (leaf: BookLeaf | null, near: boolean) => (leaf && near ? `url("${leaf.full}")` : "none");

export interface OpenBookProps extends OpenBookData {
  title: string;
  /** The page's heading and what the book is. */
  words: ReactNode;
  /** What it costs and where to get it, on the ledge. */
  children: ReactNode;
}

export function OpenBook({ title, note, cover, ratio, edge, spreads, back, pageCount, words, children }: OpenBookProps) {
  const uid = useId();
  const stops = useMemo(() => stopsOf(spreads, back !== null), [spreads, back]);
  const last = stops.length - 1;
  /** The boards of the cover, and a leaf between every two openings. */
  const count = spreads.length + 1;

  /** Where the book lies or is going to lie. */
  const [stop, setStop] = useState(0);
  /** Which pages may be fetched: none, the first two, all. */
  const [near, setNear] = useState<0 | 1 | 2>(0);

  const book = useRef<HTMLDivElement | null>(null);
  const slider = useRef<HTMLInputElement | null>(null);
  const leaves = useRef<(HTMLDivElement | null)[]>([]);
  const move = useRef({ at: 0, goal: 0, speed: 0, frame: 0, then: 0 });
  /** A hand has been on it: nothing moves by itself any more. */
  const touched = useRef(false);
  const lift = useRef<ReturnType<typeof setTimeout>[]>([]);

  const paint = useCallback(
    (at: number) => {
      const pose = poseAt(at, count);
      const box = book.current?.style;
      box?.setProperty("--open", pose.open.toFixed(4));
      box?.setProperty("--shift", pose.shift.toFixed(4));
      box?.setProperty("--read", readAt(at, spreads, back !== null, pageCount).toFixed(4));
      pose.leaves.forEach((leaf, k) => {
        // Paper that lies still is one piece; only a leaf in the air is drawn in strips.
        leaves.current[k]?.toggleAttribute("data-flat", leaf.bend === 0);
        const own = leaves.current[k]?.style;
        own?.setProperty("--turn", `${leaf.turn.toFixed(2)}deg`);
        own?.setProperty("--bend", `${leaf.bend.toFixed(3)}deg`);
        own?.setProperty("--over", leaf.over.toFixed(3));
        own?.setProperty("--under", leaf.under.toFixed(3));
      });
      const rule = slider.current;
      if (rule) {
        rule.value = String(Math.round(at * 100));
        rule.style.setProperty("--at", String(last ? at / last : 0));
      }
    },
    [back, count, last, pageCount, spreads],
  );

  const place = useCallback(
    (at: number) => {
      const m = move.current;
      cancelAnimationFrame(m.frame);
      Object.assign(m, { at, goal: at, speed: 0, frame: 0 });
      paint(at);
    },
    [paint],
  );

  const travel = useCallback(
    (goal: number) => {
      const m = move.current;
      if (calm()) return place(goal);
      m.goal = goal;
      if (m.frame) return;
      m.then = performance.now();
      const step = (now: number) => {
        // Small steps, whatever the screen's rate: the spring stays a spring on a slow phone.
        let left = Math.min(0.1, (now - m.then) / 1000);
        m.then = now;
        while (left > 0) {
          const dt = Math.min(0.012, left);
          m.speed += (PULL * (m.goal - m.at) - DAMP * m.speed) * dt;
          m.at += m.speed * dt;
          left -= dt;
        }
        if (Math.abs(m.goal - m.at) < 0.0012 && Math.abs(m.speed) < 0.012) return place(m.goal);
        paint(m.at);
        m.frame = requestAnimationFrame(step);
      };
      m.frame = requestAnimationFrame(step);
    },
    [paint, place],
  );

  const go = useCallback(
    (to: number) => {
      const next = Math.min(last, Math.max(0, Math.round(to)));
      setStop(next);
      travel(next);
    },
    [last, travel],
  );

  /** A hand on it: the lifting is over, and every page is wanted. */
  const take = () => {
    touched.current = true;
    lift.current.forEach(clearTimeout);
    setNear(2);
  };

  useEffect(() => {
    const first = spreads[0];
    if (!first) return;
    const timers = lift.current;
    const m = move.current;
    let gone = false;
    const off = whenQuiet(() => {
      if (gone || wantsLessData()) return;
      setNear((n) => (n === 0 ? 1 : n));
      if (calm()) return;
      // The page under the cover should be there when it lifts.
      const probe = new Image();
      probe.onload = probe.onerror = () => {
        const box = book.current?.getBoundingClientRect();
        if (gone || touched.current || !box || box.bottom < 0 || box.top > window.innerHeight) return;
        timers.push(
          setTimeout(() => travel(LIFT.to), 250),
          setTimeout(() => !touched.current && travel(0), 250 + LIFT.hold),
        );
      };
      probe.src = (first[1] ?? first[0])!.small;
    });
    return () => {
      gone = true;
      off();
      timers.forEach(clearTimeout);
      cancelAnimationFrame(m.frame);
      m.frame = 0;
    };
  }, [spreads, travel]);

  // The slider lies where the hand leaves it until it lets go; then the nearest leaf falls.
  const pressed = useRef(false);
  const asked = useRef(0);
  const pulled = (value: number) => {
    take();
    const at = value / 100;
    asked.current = at;
    place(calm() ? Math.round(at) : at);
    setStop(Math.round(at));
  };
  const from = useRef(0);
  const letGo = () => {
    pressed.current = false;
    go(move.current.at);
  };
  /** A screen reader moves a slider by a small part of it, without a hand on it: that is one opening on. */
  const changed = () => {
    if (pressed.current) return letGo();
    const by = asked.current - from.current;
    if (by) go(from.current + Math.sign(by) * Math.max(1, Math.round(Math.abs(by))));
  };
  const change = useRef(changed);
  useEffect(() => {
    change.current = changed;
    if (!pressed.current) from.current = stop;
  });
  useEffect(() => {
    // React's onChange is the input event; this is the one that comes when the hand lets go.
    const rule = slider.current;
    const done = () => change.current();
    rule?.addEventListener("change", done);
    return () => rule?.removeEventListener("change", done);
  }, []);
  const key = (event: KeyboardEvent) => {
    const to = { ArrowRight: stop + 1, ArrowUp: stop + 1, PageUp: stop + 1, ArrowLeft: stop - 1, ArrowDown: stop - 1, PageDown: stop - 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    take();
    go(to);
  };

  // By hand: a page is pulled over, or a press turns one.
  const drag = useRef<{ x: number; from: number; base: number; moved: boolean; time: number; speed: number } | null>(null);
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || last === 0) return;
    take();
    drag.current = { x: event.clientX, from: move.current.at, base: Math.round(move.current.goal), moved: false, time: event.timeStamp, speed: 0 };
  };
  const dragged = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const by = event.clientX - d.x;
    if (!d.moved) {
      if (Math.abs(by) < 6) return;
      d.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    // One leaf at a time: a page and a half of way for half a turn.
    const at = Math.min(last, d.base + 1, Math.max(0, d.base - 1, d.from - by / (event.currentTarget.clientWidth * 0.72)));
    const dt = Math.max(8, event.timeStamp - d.time) / 1000;
    d.speed = d.speed * 0.5 + ((at - move.current.at) / dt) * 0.5;
    d.time = event.timeStamp;
    if (calm()) move.current.at = at;
    else place(at);
  };
  const dropped = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) return go(Math.min(d.base + 1, Math.max(d.base - 1, move.current.at + d.speed * 0.18)));
    if (event.type === "pointercancel") return;
    const box = event.currentTarget.getBoundingClientRect();
    const on = d.base === 0 || (d.base < last && event.clientX > box.left + box.width / 2);
    go(d.base + (on ? 1 : -1));
  };

  const page = (leaf: BookLeaf | null, opening: number) => {
    const wanted = near === 2 || (near === 1 && opening === 0);
    return { small: pictureOf(leaf, wanted), full: fullOf(leaf, wanted) };
  };

  return (
    <section id="overview" aria-labelledby="book-title" className={`on-stone ${styles.first}`} style={{ "--ratio": ratio, "--edge": edge } as CSSProperties}>
      <div className={styles.words}>{words}</div>

      {pageCount !== null && (
        <p className={styles.letters} aria-hidden>
          <span data-say={`${pageCount} pages`} />
        </p>
      )}
      <span className={styles.light} aria-hidden>
        <span />
      </span>

      <div className={styles.stage}>
        <div
          ref={book}
          role="img"
          aria-label={`${title}. ${stops[stop]!.says}.`}
          className={styles.book}
          data-still={last === 0 || undefined}
          onPointerEnter={() => last > 0 && setNear(2)}
          onPointerDown={down}
          onPointerMove={dragged}
          onPointerUp={dropped}
          onPointerCancel={dropped}
        >
          <span className={styles.shadow} />
          <div className={styles.spread}>
            {Array.from({ length: count }, (_, k) => {
              const bent = k > 0 && k < count - 1;
              const front = k > 0 ? page(spreads[k - 1]![1], k - 1) : null;
              const behind = k < count - 1 ? page(spreads[k]![0], k) : null;
              const vars = { "--z": count - 1 - k, "--front": front?.small, "--front-full": front?.full, "--back": behind?.small, "--back-full": behind?.full } as CSSProperties;
              return (
                <div
                  key={k}
                  ref={(e) => {
                    leaves.current[k] = e;
                  }}
                  className={styles.leaf}
                  data-flat=""
                  style={vars}
                >
                  {bent ? (
                    <>
                      <Strip i={0} />
                      <span className={`${styles.face} ${styles.flat}`}>
                        <span className={styles.sheet} data-side="right" />
                      </span>
                      <span className={`${styles.face} ${styles.flat} ${styles.behind}`}>
                        <span className={styles.sheet} data-side="left" />
                      </span>
                    </>
                  ) : k === 0 ? (
                    <>
                      <span className={`${styles.face} ${styles.cover}`}>
                        {cover ? <CutPicture cuts={cover} sizes={sizesOf(COVER)} alt={`Front cover of ${title}`} first /> : <span className={styles.plain}>{title}</span>}
                      </span>
                      {count > 1 && (
                        <span className={`${styles.face} ${styles.board} ${styles.behind}`}>
                          <span className={styles.edges} />
                          <span className={styles.sheet} data-side="left">
                            {!spreads[0]![0] && note && <span>{note}</span>}
                          </span>
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className={`${styles.face} ${styles.board}`}>
                        <span className={styles.edges} />
                        <span className={styles.sheet} data-side="right">
                          {!spreads[k - 1]![1] && <span>The sample ends here.</span>}
                        </span>
                      </span>
                      {back && <span className={`${styles.face} ${styles.behind} ${styles.backCover}`} style={{ backgroundImage: near === 2 ? `url("${back}")` : undefined }} />}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className={styles.ledge}>
        {last > 0 && (
          <div className={`${pull.pull} ${styles.slider}`}>
            <label htmlFor={`${uid}-open`}>Open the book</label>
            <span aria-hidden className={styles.lies}>
              {stops[stop]!.says}
            </span>
            <input
              ref={slider}
              id={`${uid}-open`}
              type="range"
              min={0}
              max={last * 100}
              step={1}
              defaultValue={0}
              aria-valuetext={stops[stop]!.says}
              style={{ "--at": 0 } as CSSProperties}
              onFocus={() => setNear(2)}
              onPointerDown={() => {
                pressed.current = true;
              }}
              onInput={(event) => pulled(Number(event.currentTarget.value))}
              onKeyDown={key}
            />
            {/* The same places for a mouse or a finger; the keyboard has them on the slider. */}
            <ol aria-hidden className={styles.stops}>
              {stops.map(({ label }, k) => (
                <li key={label} data-on={k === stop || undefined} style={{ "--k": k / last } as CSSProperties}>
                  <span
                    onClick={() => {
                      take();
                      go(k);
                    }}
                  >
                    {label}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
        <div className={styles.buy}>{children}</div>
      </div>
    </section>
  );
}

/** A strip of a leaf, with the rest of the leaf hanging on it. */
function Strip({ i }: { i: number }) {
  return (
    <span className={styles.strip} style={{ "--i": i } as CSSProperties}>
      <span className={styles.recto} />
      <span className={styles.verso} />
      {i < STRIPS - 1 && <Strip i={i + 1} />}
    </span>
  );
}
