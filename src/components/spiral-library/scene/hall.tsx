"use client";

/**
 * The building round the tower: loaded once, drawn round the reader. If its files do not
 * arrive, the tower stands in the dark on its own, as it always could.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useState } from "react";

import { loadHall, releaseHall } from "./hall-files";
import { HallModel } from "./hall-model";
import { useScene } from "./scene-context";
import type { Quality } from "./textures";

export function Hall({
  quality,
  anisotropy,
  bottom,
  onSettled,
}: {
  quality: Quality;
  anisotropy: number;
  /** The height of the floor the tower stands on. */
  bottom: number;
  /** The hall stands (true), or never will (false). */
  onSettled: (standing: boolean) => void;
}) {
  const { progressRef } = useScene();
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const [model, setModel] = useState<HallModel | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    let built: HallModel | null = null;
    let files: Awaited<ReturnType<typeof loadHall>> | null = null;
    const fine = quality === "high";
    loadHall({ fine, anisotropy }, stop.signal)
      .then((all) => {
        files = all;
        if (stop.signal.aborted) return releaseHall(all);
        // Up to the graphics card now, behind the still picture, and not on the first step.
        for (const t of [all.right, all.left, all.hall, all.stone, all.floor, all.glass]) gl.initTexture(t);
        built = new HallModel(all, { mirrors: fine, bottom });
        setModel(built);
        onSettled(true);
        invalidate();
      })
      .catch(() => {
        if (!stop.signal.aborted) onSettled(false);
      });
    return () => {
      stop.abort();
      built?.dispose();
      if (built && files) releaseHall(files);
    };
  }, [quality, anisotropy, bottom, gl, invalidate, onSettled]);

  useFrame((state) => model?.prepare(progressRef.current, state.gl, state.scene, state.camera));

  return model ? <primitive object={model.group} /> : null;
}
