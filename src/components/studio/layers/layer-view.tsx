"use client";

import { RotateCcw, RotateCw } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode } from "react";

import pullStyles from "@/components/controls/pull.module.css";
import { bandsInWords, type StudioBand, type StudioPart } from "@/lib/studio-models";
import { wantsLessData, whenQuiet } from "@/lib/when-quiet";

import type { LayerScene } from "./layer-scene";
import styles from "./layer-view.module.css";
import { Letters } from "./letters";
import { LAYER_SQUARE, StillPicture } from "./still-picture";

/**
 * THE FIRST SCREEN OF A PRODUCT — one printed part, and how many layers it is made of.
 * It can be turned, shown in the colours its files come in, and pulled apart into the
 * slabs a printer lays.
 *
 * WHAT LOADS WHEN. The server sends the words, the number and a still of the part in
 * its first colours. After the page has loaded and the browser is idle, or as soon as
 * a control is touched, the scene is fetched and drawn over the still in exactly the
 * same place; then it shows once what the slider does. With reduced motion it does not
 * show anything by itself, with data saver it waits for a touch, and without WebGL the
 * stills stay and the pieces can still be looked at one by one.
 */

/** The scene takes the still's place, then opens and closes once: when, in ms, and how far. */
const SHOW = { wait: 650, open: 1300, hold: 1250, close: 1150, to: 0.62 } as const;
const TURN = Math.PI / 6;

const smooth = (t: number) => t * t * (3 - 2 * t);
const number = new Intl.NumberFormat("en-US");

/** 124.4 → "124"; a small piece keeps its tenths: 5.5 → "5.5". */
const mm = (v: number) => number.format(v < 10 ? v : Math.round(v));

function sizeInWords([wide, tall, deep]: StudioPart["size"]) {
  return `${mm(wide)} × ${mm(deep)} × ${mm(tall)} mm`;
}

/** The bands of a colour version, drawn at their true heights. */
function column(bands: readonly StudioBand[], tall: number) {
  const stops = bands.map(([from, colour], k) => {
    const next = bands[k + 1]?.[0] ?? tall;
    return `${colour} ${((from / tall) * 100).toFixed(1)}% ${((next / tall) * 100).toFixed(1)}%`;
  });
  return `linear-gradient(to top, ${stops.join(", ")})`;
}

export interface LayerViewProps {
  slug: string;
  parts: StudioPart[];
  /** The name of the product: the page's heading. */
  title: ReactNode;
  /** What it is, and where to get it. */
  children: ReactNode;
}

export function LayerView({ slug, parts, title, children }: LayerViewProps) {
  const uid = useId();
  const [piece, setPiece] = useState(0);
  const [version, setVersion] = useState(0);
  /** "waiting": the still; "drawn": the scene is on; "none": no WebGL. */
  const [stage, setStage] = useState<"waiting" | "drawn" | "none">("waiting");

  const square = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const slider = useRef<HTMLInputElement | null>(null);
  const marks = useRef<(HTMLSpanElement | null)[]>([]);
  const scene = useRef<LayerScene | null>(null);
  const loading = useRef<Promise<void> | null>(null);
  const wanted = useRef({ piece: 0, version: 0 });
  /** The visitor has taken over: nothing moves by itself any more. */
  const touched = useRef(false);
  const showing = useRef(0);

  const part = parts[piece];
  const bands = part.versions[version].bands;

  const setSlider = useCallback((value: number) => {
    const input = slider.current;
    if (!input) return;
    input.value = String(Math.round(value * 100));
    input.style.setProperty("--at", String(value));
  }, []);

  /**
   * Draws the piece that is wanted now. If another was asked for before it arrived, the
   * answer to that one decides; a colour chosen meanwhile is painted on.
   */
  const present = useCallback(
    async (made: LayerScene) => {
      const { piece: p, version: q } = wanted.current;
      if (!(await made.show(parts[p], parts[p].versions[q].bands))) return;
      if (wanted.current.version !== q) made.paint(parts[p].versions[wanted.current.version].bands);
      setStage("drawn");
    },
    [parts],
  );

  const load = useCallback(() => {
    loading.current ??= (async () => {
      try {
        const { createLayerScene } = await import("./layer-scene");
        const surface = canvas.current;
        const box = square.current;
        if (!surface || !box) return;
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const made = createLayerScene({
          canvas: surface,
          still: calm,
          onLost: () => setStage("none"),
          onDrawn: (open, list) => {
            const strength = Math.min(1, Math.max(0, (open - 0.3) / 0.3));
            list.forEach((mark, k) => {
              const at = marks.current[k];
              if (!at) return;
              at.style.transform = `translate(${mark.x.toFixed(1)}px, ${mark.y.toFixed(1)}px)`;
              at.style.opacity = String(strength);
              at.textContent = `${mark.mm < 10 ? mark.mm.toFixed(1) : Math.round(mark.mm)} mm`;
            });
          },
        });
        if (!made) return setStage("none");
        scene.current = made;
        const fit = () => {
          const c = surface.getBoundingClientRect();
          const s = box.getBoundingClientRect();
          if (c.width && s.width) made.resize(c.width, c.height, { x: s.left - c.left + s.width / 2, y: s.top - c.top + s.height / 2, side: s.width });
        };
        fit();
        const sizes = new ResizeObserver(fit);
        sizes.observe(surface);
        const sight = new IntersectionObserver(([e]) => made.rest(!e.isIntersecting));
        sight.observe(surface);
        cleanup.current = () => {
          sizes.disconnect();
          sight.disconnect();
        };
        await present(made);
        if (calm || touched.current || scene.current !== made) return;
        // Once, by itself: apart and together again.
        const began = performance.now() + SHOW.wait;
        const frame = (now: number) => {
          if (touched.current || !scene.current) return;
          const at = now - began;
          const { open, hold, close, to } = SHOW;
          const value = at < 0 ? 0 : at < open ? smooth(at / open) * to : at < open + hold ? to : at < open + hold + close ? (1 - smooth((at - open - hold) / close)) * to : 0;
          made.apart(value, true);
          setSlider(value);
          if (at < open + hold + close) showing.current = requestAnimationFrame(frame);
        };
        showing.current = requestAnimationFrame(frame);
      } catch (error) {
        console.warn("[studio] the part could not be drawn:", error);
        setStage("none");
      }
    })();
    return loading.current;
  }, [present, setSlider]);

  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => {
    const stop = whenQuiet(() => {
      if (!wantsLessData()) void load();
    });
    return () => {
      stop();
      cancelAnimationFrame(showing.current);
      cleanup.current?.();
      scene.current?.destroy();
      scene.current = null;
      loading.current = null;
    };
  }, [load]);

  /** A hand on any control: the show is over, and the scene is wanted now. */
  const take = () => {
    if (!touched.current) {
      touched.current = true;
      cancelAnimationFrame(showing.current);
    }
    return load();
  };

  const choosePiece = (next: number) => {
    wanted.current = { piece: next, version: 0 };
    setPiece(next);
    setVersion(0);
    const made = scene.current;
    void take();
    // A scene that is still on its way starts with this piece.
    if (made) present(made).catch(() => setStage("none"));
  };
  const chooseVersion = (next: number) => {
    wanted.current.version = next;
    setVersion(next);
    void take();
    scene.current?.paint(part.versions[next].bands);
  };
  const pull = (value: number) => {
    slider.current?.style.setProperty("--at", String(value / 100));
    void take().then(() => scene.current?.apart(Number(slider.current?.value ?? 0) / 100));
  };
  const turn = (way: 1 | -1) => {
    void take().then(() => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (calm) scene.current?.turn(way * TURN);
      else scene.current?.turn(way * TURN * 2.8, true);
    });
  };

  // Turning by hand. A finger that goes up or down scrolls the page (`touch-action: pan-y`).
  const drag = useRef({ on: false, x: 0, at: 0, speed: 0 });
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { on: true, x: e.clientX, at: e.timeStamp, speed: 0 };
    void take();
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d.on) return;
    const by = (e.clientX - d.x) * 0.0085;
    const dt = Math.max(8, e.timeStamp - d.at) / 1000;
    d.speed = d.speed * 0.6 + (by / dt) * 0.4;
    d.x = e.clientX;
    d.at = e.timeStamp;
    scene.current?.turn(by);
  };
  const up = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d.on) return;
    d.on = false;
    if (e.timeStamp - d.at < 90 && Math.abs(d.speed) > 0.3) scene.current?.turn(Math.max(-9, Math.min(9, d.speed)), true);
  };

  const facts = [`${number.format(part.layers)} layers of 0.2 mm`, part.filament && `${part.filament} of filament`, part.time && `${part.time.replace(/ h$/, " hours")} to print`].filter(Boolean);

  return (
    <section className={styles.hero} data-stage={stage} aria-labelledby="product-title">
      <Letters of={[number.format(part.layers), "layers"]} />

      <div className={styles.title}>{title}</div>

      <div className={styles.stage}>
        <div ref={square} className={styles.square}>
          <StillPicture still={part.still} name={slug} alt={`${part.name}, 3D render of its file`} square={LAYER_SQUARE} className={styles.still} first={piece === 0} />
          <div className={styles.window}>
            <canvas ref={canvas} className={styles.canvas} aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
            <div className={styles.marks} aria-hidden="true">
              {[0, 1, 2].map((k) => (
                <span
                  key={k}
                  ref={(e) => {
                    marks.current[k] = e;
                  }}
                />
              ))}
            </div>
          </div>
        </div>
        <div className={styles.turns}>
          <button type="button" onClick={() => turn(-1)} aria-label={`Turn the ${part.name.toLowerCase()} to the left`}>
            <RotateCcw aria-hidden />
          </button>
          <button type="button" onClick={() => turn(1)} aria-label={`Turn the ${part.name.toLowerCase()} to the right`}>
            <RotateCw aria-hidden />
          </button>
        </div>
      </div>

      <div className={styles.controls}>
        {parts.length > 1 && (
          <fieldset className={styles.pieces}>
            <legend>Piece</legend>
            {parts.map((p, k) => (
              <label key={p.id}>
                <input type="radio" name={`${uid}-piece`} checked={k === piece} onChange={() => choosePiece(k)} />
                <span>{p.name}</span>
              </label>
            ))}
          </fieldset>
        )}

        {part.versions.length > 1 && (
          <fieldset className={styles.versions}>
            <legend>Colors in the files</legend>
            {part.versions.map((v, k) => (
              <label key={v.name}>
                <input type="radio" name={`${uid}-version`} checked={k === version} onChange={() => chooseVersion(k)} />
                <span>
                  <i style={{ background: column(v.bands, part.size[1]) }} />
                  {v.name}
                </span>
              </label>
            ))}
          </fieldset>
        )}

        <div className={`${pullStyles.pull} mt-[0.35rem] flex-[1_0_100%]`} data-pull>
          <label htmlFor={`${uid}-pull`}>Pull it apart</label>
          <input
            ref={slider}
            id={`${uid}-pull`}
            type="range"
            min={0}
            max={100}
            step={1}
            defaultValue={0}
            style={{ "--at": 0 } as CSSProperties}
            onPointerDown={() => void take()}
            onKeyDown={() => void take()}
            onInput={(e) => pull(Number(e.currentTarget.value))}
          />
          <p aria-hidden="true">
            <span>Together</span>
            <span>Apart</span>
          </p>
        </div>
      </div>

      <div className={styles.rest}>{children}</div>

      <div className={styles.facts}>
        <p aria-live="polite">
          <b>{part.name}</b> {sizeInWords(part.size)}, {facts.join(", ")}. {bandsInWords(bands)}
        </p>
        {stage === "none" && <p>The part could not be drawn in 3D here, so this is its picture.</p>}
      </div>
    </section>
  );
}
