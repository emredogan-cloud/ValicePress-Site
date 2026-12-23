"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { InlineScript } from "@/components/light/inline-script";
import { useLight } from "@/components/light/use-light";
import { chooseLight, FIRST_HOUR, formatHour, LAST_HOUR, LIGHT_SCRIPT, lightAt, showHour } from "@/lib/light";

import { FIRST_ROOM, LEDGE_FILES, LEDGE_ROOMS, NAMES_AT, PHONE, roomPictures, TALL, type LedgeThing } from "./ledge-rooms";
import type { Room, Scene } from "./ledge-scene";
import styles from "./ledge.module.css";

/**
 * THE LEDGE — the home page's first screen. A stone wall, a ledge with real
 * things of ours on it, and the light of a stained-glass window that falls where
 * the visitor's own clock puts it.
 *
 * WHAT LOADS WHEN. The server sends the words, the links and a still picture of
 * the wall before the light has come in (16 to 30 KB). After the page has loaded
 * and the browser is idle, the scene is fetched and drawn over the picture, and
 * the light walks in. Until then, and if it never comes (no WebGL, a failed
 * download, data saver), everything on this screen already works.
 *
 * The three lines are an accordion: one is always open, and it decides what
 * stands on the ledge. The names under the things are links to them.
 */

const DATA_SAVER = "(prefers-reduced-data: reduce)";

/**
 * Asks for the right one of the four stills as soon as the page's first bytes are here, a second before the style
 * sheet is on a slow phone. It runs before the head's own script (which waits for the styles), so it finds the light itself.
 */
const PRELOAD = `${LIGHT_SCRIPT};(function(){try{var d=document,l=d.createElement("link");l.rel="preload";l.as="image";l.fetchPriority="high";l.href="${LEDGE_FILES}/"+(d.documentElement.getAttribute("data-light")==="night"?"night":"day")+(matchMedia("${TALL}").matches?"-tall":"")+".webp";d.head.appendChild(l)}catch(e){}})()`;

/** The clock's hour in the slider before React arrives; the same rule as `@/lib/light`. */
const CLOCK = `(function(){try{var h=10.4,c=null;try{c=localStorage.getItem("valice-light")}catch(e){}if(c==="night")h=20.6;else if(c!=="day"){var n=new Date;h=n.getHours()+n.getMinutes()/60;h=h<5?22:Math.min(22,Math.max(7,h))}var i=document.getElementById("ledge-hour"),o=document.getElementById("ledge-hour-shown"),m=Math.round(h*60);if(i)i.value=h;if(o)o.textContent=Math.floor(m/60)+":"+("0"+m%60).slice(-2)}catch(e){}})()`;

type NavigatorWithData = Navigator & { connection?: { saveData?: boolean } };

function wantsLessData() {
  return Boolean((navigator as NavigatorWithData).connection?.saveData) || window.matchMedia(DATA_SAVER).matches;
}

/** After the page's own work: loaded, then idle. */
function whenQuiet(run: () => void): () => void {
  let idle = 0;
  let timer = 0;
  const wait = () => {
    if ("requestIdleCallback" in window) idle = window.requestIdleCallback(run, { timeout: 2500 });
    else timer = (window as Window).setTimeout(run, 400);
  };
  if (document.readyState === "complete") wait();
  else window.addEventListener("load", wait, { once: true });
  return () => {
    window.removeEventListener("load", wait);
    if (idle) window.cancelIdleCallback(idle);
    clearTimeout(timer);
  };
}

export interface LedgeRoute {
  label: string;
  href: string;
}

export function Ledge({ routes }: { routes: Record<Room, { main: LedgeRoute; also?: LedgeRoute }> }) {
  const { hour } = useLight();
  const [room, setRoom] = useState<Room>(FIRST_ROOM);
  /** "waiting": the still; "drawn": the scene is on; "still": it will not come, show the lit still. */
  const [stage, setStage] = useState<"waiting" | "drawn" | "still">("waiting");
  const root = useRef<HTMLElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const scene = useRef<Scene | null>(null);
  const latest = useRef({ room, hour });

  useEffect(() => {
    latest.current = { room, hour };
  }, [room, hour]);

  useEffect(() => {
    let cancelled = false;
    const page = root.current?.closest<HTMLElement>(".light-page") ?? null;
    const start = async () => {
      if (cancelled) return;
      if (wantsLessData()) return setStage("still");
      try {
        const { createScene } = await import("./ledge-scene");
        if (cancelled || !canvas.current) return;
        const made = await createScene({
          canvas: canvas.current,
          pictures: roomPictures(window.matchMedia(PHONE).matches),
          room: latest.current.room,
          hour: latest.current.hour,
          still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          isNight: (h) => lightAt(h) === "night",
          // The whole page stands on the colour the stone has at this hour.
          onGround: (ground) => page?.style.setProperty("--vp-ground", ground.join(" ")),
          onLost: () => setStage("still"),
        });
        if (cancelled) return made?.destroy();
        if (!made) return setStage("still");
        scene.current = made;
        // The visitor may have pressed something while it was loading.
        made.setHour(latest.current.hour);
        made.setRoom(latest.current.room).catch(() => {});
        setStage("drawn");
      } catch (error) {
        console.warn("[ledge] the scene could not be drawn:", error);
        if (!cancelled) setStage("still");
      }
    };
    const stop = whenQuiet(() => void start());
    return () => {
      cancelled = true;
      stop();
      scene.current?.destroy();
      scene.current = null;
      page?.style.removeProperty("--vp-ground");
    };
  }, []);

  useEffect(() => scene.current?.setHour(hour), [hour]);

  // The light leans a little towards the mouse. Not on touch: there is no pointer to follow.
  useEffect(() => {
    const element = root.current;
    if (!element || stage !== "drawn" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      scene.current?.lean((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
    };
    element.addEventListener("pointermove", move, { passive: true });
    return () => element.removeEventListener("pointermove", move);
  }, [stage]);

  const open = (next: Room) => {
    setRoom(next);
    scene.current?.setRoom(next).catch(() => {
      // Its pictures did not arrive. The words and links changed all the same.
    });
  };
  const hold = (thing: LedgeThing | null) => scene.current?.hold(thing ? [thing.x, thing.y] : null);

  const shown = LEDGE_ROOMS.find((r) => r.key === room) ?? LEDGE_ROOMS[0];

  return (
    <section ref={root} className={styles.ledge} data-room={room} data-stage={stage} aria-labelledby="ledge-title" data-holds-popup>
      <InlineScript html={PRELOAD} early />
      <noscript>
        <style>{`.${styles.panel}{grid-template-rows:1fr!important}.${styles.panel}>div{visibility:visible!important}.${styles.clock}{display:none!important}`}</style>
      </noscript>

      <div className={styles.view}>
        {/* Four stills, one of which is ever fetched: a hidden lazy image is left alone. */}
        {(["day", "night"] as const).map((light) => (
          <picture key={light} className={styles.still} data-for={light}>
            <source media={TALL} srcSet={`${LEDGE_FILES}/${light}-tall.webp`} />
            <img src={`${LEDGE_FILES}/${light}.webp`} alt="" width={1800} height={1125} loading="lazy" decoding="async" />
          </picture>
        ))}
        {stage === "still" &&
          (["day", "night"] as const).map((light) => (
            <picture key={light} className={`${styles.still} ${styles.lit}`} data-for={light}>
              <source media={TALL} srcSet={`${LEDGE_FILES}/${light}-lit-tall.webp`} />
              <img src={`${LEDGE_FILES}/${light}-lit.webp`} alt="" width={1800} height={1125} loading="lazy" decoding="async" />
            </picture>
          ))}
        <canvas ref={canvas} className={styles.scene} aria-hidden="true" />

        {/* Without the scene the ledge always shows the objects, so it is their names that stand under it. */}
        <ul className={styles.names} aria-label="On the ledge">
          {(stage === "still" ? LEDGE_ROOMS.find((r) => r.key === FIRST_ROOM)! : shown).things.map((thing) => (
            <li key={thing.href} style={{ "--x": thing.x / 9.2 + 0.5, "--y": NAMES_AT } as React.CSSProperties}>
              <Link
                href={thing.href}
                onMouseEnter={() => hold(thing)}
                onMouseLeave={() => hold(null)}
                onFocus={() => hold(thing)}
                onBlur={() => hold(null)}
              >
                {thing.name}
                <small>{thing.note}</small>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.words}>
        <h1 id="ledge-title" className="sr-only">
          Valice: books to read, objects to print, shirts to wear
        </h1>
        {LEDGE_ROOMS.map((r) => {
          const { main, also } = routes[r.key];
          return (
            <div key={r.key} className={styles.line}>
              <h2>
                <button type="button" aria-expanded={r.key === room} aria-controls={`ledge-${r.key}`} onClick={() => open(r.key)}>
                  {r.heading}
                </button>
              </h2>
              <div id={`ledge-${r.key}`} className={styles.panel} data-open={r.key === room}>
                <div>
                  <p>{r.text}</p>
                  <p className={styles.ways}>
                    <Link className={styles.go} href={main.href}>
                      {main.label}
                    </Link>
                    {also && <Link href={also.href}>{also.label}</Link>}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.clock} style={{ "--y": NAMES_AT } as React.CSSProperties}>
        <label htmlFor="ledge-hour">Time of day</label>
        <output id="ledge-hour-shown" htmlFor="ledge-hour" suppressHydrationWarning>
          {formatHour(hour)}
        </output>
        <button type="button" onClick={() => chooseLight("clock")}>
          Use my clock
        </button>
        <input
          id="ledge-hour"
          type="range"
          min={FIRST_HOUR}
          max={LAST_HOUR}
          step={0.1}
          value={hour}
          aria-valuetext={formatHour(hour)}
          onChange={(e) => showHour(Number(e.currentTarget.value))}
          suppressHydrationWarning
        />
      </div>
      <InlineScript html={CLOCK} />
    </section>
  );
}
