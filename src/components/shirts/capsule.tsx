"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";

import { wantsLessData, whenQuiet } from "@/lib/when-quiet";

import { Drawing, type DrawingPicture } from "./drawing";
import { ShirtHand, type Place } from "./shirt-hand";
import { ShirtStill, type ShirtScale } from "./shirt-still";
import styles from "./shirts.module.css";

type Side = "front" | "back";
const SIDES: readonly (readonly [Side, string])[] = [
  ["back", "Back"],
  ["front", "Front"],
];

export interface TurningShirt {
  slug: string;
  name: string;
  subtitle: string;
  summary: string;
  widths: readonly number[];
  /** The first is the one it is shown on. */
  cloths: readonly { name: string; colour: string }[];
  inks: readonly { name: string; colour: string }[];
  sides: Record<Side, { alt: string; still: Record<string, string>; art: string; flat: DrawingPicture }>;
}

interface Props {
  shirts: readonly TurningShirt[];
  /** The address of the 3D shirt. */
  mesh: string;
  picture: { width: number; height: number };
  scale: ShirtScale;
}

const calmly = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The two-sided shirts on their rail. Each can be taken and turned, by hand or with the
 * choice under it; its cloth can be changed, and one ink looked at alone. Without 3D the
 * same choices show the still of the other side or the other cloth.
 */
export function Capsule({ shirts, mesh, picture, scale }: Props) {
  const [flat, setFlat] = useState(false);
  const hand = useRef<ShirtHand | null>(null);
  /** A visitor has reached for a shirt: the first one no longer turns by itself. */
  const touched = useRef(false);
  const firstPlace = useRef<Place | null>(null);
  const touch = useCallback(() => {
    touched.current = true;
  }, []);
  const keepFirst = useCallback((place: Place) => {
    firstPlace.current = place;
  }, []);

  useEffect(() => {
    const mine = new ShirtHand(mesh, () => setFlat(true));
    hand.current = mine;
    let later = 0;
    let watch: IntersectionObserver | null = null;
    const stop = whenQuiet(() => {
      if (wantsLessData()) return;
      void mine.load().then((scene) => {
        const first = firstPlace.current;
        if (!scene || !first || calmly() || !("IntersectionObserver" in window)) return;
        // Once, when it is in sight: the first shirt turns round and back, so one sees that it can.
        watch = new IntersectionObserver(
          ([entry]) => {
            if (!entry.isIntersecting) return;
            watch?.disconnect();
            if (touched.current) return;
            void mine.take(first).then((taken) => {
              if (!taken || touched.current) return;
              taken.face("front");
              later = window.setTimeout(() => !touched.current && taken.face("back"), 2300);
            });
          },
          { threshold: 0.6 },
        );
        watch.observe(first.frame);
      });
    });
    return () => {
      stop();
      clearTimeout(later);
      watch?.disconnect();
      mine.destroy();
      hand.current = null;
    };
  }, [mesh]);

  return (
    <ul className={styles.capsule} data-flat={flat || undefined}>
      {shirts.map((shirt, k) => (
        <li key={shirt.slug}>
          <Turning shirt={shirt} hand={hand} onTouch={touch} onPlace={k === 0 ? keepFirst : undefined} picture={picture} scale={scale} flat={flat} first={k === 0} />
        </li>
      ))}
    </ul>
  );
}

function Turning({
  shirt,
  hand,
  onTouch,
  onPlace,
  picture,
  scale,
  flat,
  first,
}: {
  shirt: TurningShirt;
  hand: RefObject<ShirtHand | null>;
  onTouch: () => void;
  onPlace?: (place: Place) => void;
  picture: Props["picture"];
  scale: ShirtScale;
  flat: boolean;
  first: boolean;
}) {
  const [side, setSide] = useState<Side>("back");
  const [cloth, setCloth] = useState(shirt.cloths[0].name);
  const [ink, setInk] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const place = useRef<Place | null>(null);
  const colourOf = (name: string) => shirt.cloths.find((c) => c.name === name)!.colour;

  useEffect(() => {
    if (!frame.current) return;
    place.current = {
      frame: frame.current,
      front: shirt.sides.front.art,
      back: shirt.sides.back.art,
      cloth: shirt.cloths[0].colour,
      side: "back",
      ink: null,
      turned: setSide,
      live: (is) => {
        setLive(is);
        if (is) return;
        // A still shows the whole drawing.
        if (place.current) place.current.ink = null;
        setInk(null);
      },
    };
    onPlace?.(place.current);
  }, [shirt, onPlace]);

  const take = useCallback(() => {
    onTouch();
    return place.current ? (hand.current?.take(place.current) ?? Promise.resolve(null)) : Promise.resolve(null);
  }, [hand, onTouch]);

  function turnTo(next: Side) {
    setSide(next);
    if (place.current) place.current.side = next;
    void take().then((scene) => scene?.face(next, calmly()));
  }
  function wear(name: string) {
    setCloth(name);
    if (place.current) place.current.cloth = colourOf(name);
    void take().then((scene) => scene?.cloth(colourOf(name)));
  }
  function look(colour: string) {
    const next = ink === colour ? null : colour;
    setInk(next);
    if (place.current) place.current.ink = next;
    void take().then((scene) => {
      if (scene) scene.only(next);
      else setInk(null);
    });
  }

  // ---- by hand ----
  const drag = useRef<{ x: number; at: number; speed: number; moved: number; early: number } | null>(null);
  /** A drag as long as the shirt is wide turns it half round. */
  const radians = (px: number) => (px / ((frame.current?.clientWidth ?? 500) / picture.width)) * (Math.PI / 5.4);

  function enter(e: PointerEvent) {
    if (e.pointerType !== "mouse" || flat) return;
    const from = e.clientX - (frame.current?.getBoundingClientRect().left ?? 0) < (frame.current?.clientWidth ?? 0) / 2;
    const already = place.current && hand.current?.holds(place.current);
    void take().then((scene) => {
      // It is brushed by the hand that comes in.
      if (scene && !already && !drag.current && !calmly()) scene.letGo(from ? 1.5 : -1.5);
    });
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || flat) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, at: e.timeStamp, speed: 0, moved: 0, early: 0 };
    void take().then((scene) => {
      if (scene && drag.current?.early) scene.drag(drag.current.early);
    });
  }
  function move(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const by = radians(e.clientX - d.x);
    const dt = Math.max(1, e.timeStamp - d.at);
    d.moved += Math.abs(e.clientX - d.x);
    d.speed = d.speed * 0.55 + ((by / dt) * 1000) * 0.45;
    d.x = e.clientX;
    d.at = e.timeStamp;
    if (place.current && hand.current?.holds(place.current)) void take().then((scene) => scene?.drag(by));
    else d.early += by;
  }
  function up(e: PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (e.type === "pointerup" && d.moved < 6) return turnTo(side === "back" ? "front" : "back");
    const speed = e.timeStamp - d.at > 90 ? 0 : d.speed;
    void take().then((scene) => scene?.letGo(speed));
  }

  const id = `turn-${shirt.slug}`;
  return (
    <article id={shirt.slug} aria-labelledby={`${id}-name`} className={styles.shirt}>
      <div className={styles.stage} data-live={live || undefined} onPointerEnter={enter} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div ref={frame} className={styles.frame}>
          {SIDES.map(([key]) => (
            <ShirtStill
              key={key}
              path={shirt.sides[key].still[cloth]}
              widths={shirt.widths}
              picture={picture}
              scale={scale}
              alt={shirt.sides[key].alt}
              first={first && key === "back"}
              className={styles[key]}
            />
          ))}
        </div>
      </div>

      <div className={styles.words}>
        <h3 id={`${id}-name`}>{shirt.name}</h3>
        <p>{shirt.subtitle}</p>

        <div className={styles.choices}>
          <fieldset className={styles.choice}>
            <legend className="sr-only">{`Side of ${shirt.name}`}</legend>
            {SIDES.map(([key, label]) => (
              <label key={key}>
                <input type="radio" name={`${id}-side`} value={key} checked={side === key} onChange={() => turnTo(key)} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className={`${styles.choice} ${styles.cloths}`}>
            <legend className="sr-only">{`Cloth of ${shirt.name}`}</legend>
            {shirt.cloths.map((c) => (
              <label key={c.name}>
                <input type="radio" name={`${id}-cloth`} value={c.name} checked={cloth === c.name} onChange={() => wear(c.name)} />
                <span>
                  <i style={{ backgroundColor: c.colour }} aria-hidden />
                  {c.name}
                </span>
              </label>
            ))}
          </fieldset>
        </div>

        <div role="group" aria-label={`One ink of ${shirt.name} alone`} className={styles.inks}>
          {shirt.inks.map((i) => (
            <button key={i.name} type="button" aria-pressed={ink === i.colour} disabled={flat} onClick={() => look(i.colour)}>
              <i style={{ backgroundColor: i.colour }} aria-hidden />
              {i.name}
            </button>
          ))}
        </div>

        <Drawing
          id={`${id}-drawing`}
          name={shirt.name}
          text={shirt.summary}
          pictures={SIDES.map(([key, label]) => ({ ...shirt.sides[key].flat, label }))}
        />
      </div>
    </article>
  );
}
