"use client";

/**
 * The reader's eye. It goes where the page's own scroll says — never anywhere
 * else, and never on its own.
 *
 * It starts at the nave's door (progress −1), walks up to the tower (0), and then
 * goes down it.
 *
 * FULL MOTION: it eases towards the place the scroll has reached, and turns
 * round the column with the spiral. The approach is exponential, so it slows
 * into a shelf and cannot overshoot. Its speed is capped — a few shelves a
 * second for a short way, so a flung trackpad cannot whip the room past — but
 * the cap grows with the distance, so a jump from the rail to a shelf far down
 * is flown in about a second rather than a long ride.
 *
 * At the door it also leans a little with the mouse, so the piers slide past each
 * other as they do for someone standing there. Not for a finger, and not at the
 * shelves, where the pointer has books to point at.
 *
 * REDUCED MOTION: it does not travel. It cuts to the nearest shelf — from the
 * door to the top one — and stays there until the scroll reaches the next one.
 *
 * The key light rides with it, above and to its left, so the column's round
 * reads the same from every shelf.
 */
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { DirectionalLight, Fog, PerspectiveCamera } from "three";

import { type CameraFrame, cutTo, eyeAt } from "../library-geometry";
import { useScene } from "./scene-context";

const RATE = 6.5;
/** Shelves per second, at most, for a short way. */
const TOP_SPEED = 3.2;
/** For a long way, the cap is this many times the distance left, per second: about a second for any journey. */
const FAR_RATE = 3;
/** The walk from the door, the whole of it, takes at least this many seconds. */
const WALK_SECONDS = 1.7;
/** How far the reader leans at the door for a mouse at the edge of the stage: to the side and up, in covers' heights. */
const LEAN = { x: 0.62, y: 0.2 };

export function CameraRig({
  target,
  frame,
  door,
  motion,
  leans,
}: {
  /** The scroll's progress from the door and through the shelves, written by the page. */
  target: { current: number };
  frame: CameraFrame;
  /** The lens at the nave's door, in degrees (`doorLens`). */
  door: number;
  motion: "full" | "reduced";
  /** The reader has a mouse, and a machine that can keep up with it. */
  leans: boolean;
}) {
  const { progressRef } = useScene();
  const key = useRef<DirectionalLight>(null);
  const started = useRef(false);
  const lens = useRef({ fov: 0, far: 0 });
  const lean = useRef({ x: 0, y: 0 });

  useFrame((state, dt) => {
    const camera = state.camera as PerspectiveCamera;
    const goal = target.current;
    let p = started.current ? progressRef.current : goal;
    started.current = true;
    if (motion === "reduced") {
      p = cutTo(goal);
    } else if (p !== goal) {
      const step = dt > 0 ? Math.min(dt, 0.05) : 1 / 60;
      const eased = p + (goal - p) * (1 - Math.exp(-RATE * step));
      const cap = (p < 0 ? 1 / WALK_SECONDS : Math.max(TOP_SPEED, Math.abs(goal - p) * FAR_RATE)) * step;
      const capped = p + Math.max(-cap, Math.min(cap, eased - p));
      // A thousandth of a shelf is a fifth of a pixel: close enough to stop asking for frames.
      p = Math.abs(goal - capped) < 1e-3 ? goal : capped;
      if (p !== goal) state.invalidate();
    }
    progressRef.current = p;

    const at = eyeAt(p, frame, door);
    const near = lean.current;
    if (leans && motion === "full") {
      const share = Math.min(1, Math.max(0, -p * 1.15));
      const [x, y] = [state.pointer.x * LEAN.x * share, state.pointer.y * LEAN.y * share];
      const k = 1 - Math.exp(-4.5 * (dt > 0 ? Math.min(dt, 0.05) : 1 / 60));
      near.x += (x - near.x) * k;
      near.y += (y - near.y) * k;
      if (Math.abs(x - near.x) + Math.abs(y - near.y) > 2e-3) state.invalidate();
    }
    camera.position.set(at.x + near.x, at.y + near.y, at.z);
    camera.rotation.set(at.pitch - near.y * 0.02, at.azimuth + near.x * 0.02, 0, "YXZ");
    // The far end: across the whole nave from the door, across the hall from the shelves.
    const far = Math.hypot(at.x, at.z) + 30;
    if (lens.current.fov !== at.fov || lens.current.far !== far) {
      lens.current = { fov: at.fov, far };
      camera.fov = at.fov;
      // Near enough that the floor passing under the camera at the last shelf
      // is never cut off (distance − 7 was: a hard edge across the floor).
      camera.near = 0.3;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    // The dark behind the column keeps its distance from the reader.
    const fog = state.scene.fog as Fog | null;
    if (fog) {
      fog.near = far - 30.5;
      fog.far = far - 19;
    }

    const light = key.current;
    if (light) {
      light.position.set(at.x * 0.8 - at.z * 0.35, at.y + 4.5, at.z * 0.8 + at.x * 0.35);
      light.target.position.set(0, at.y + Math.tan(at.pitch) * Math.hypot(at.x, at.z) - 0.5, 0);
      light.target.updateMatrixWorld();
    }
  });

  return (
    <>
      <hemisphereLight args={["#ffd9a8", "#140c07", 1.15]} />
      <directionalLight ref={key} color="#ffe4bc" intensity={1.9} />
    </>
  );
}
