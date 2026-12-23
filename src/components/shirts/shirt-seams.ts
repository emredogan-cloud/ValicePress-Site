/**
 * The seams of the shirt as a height map: collar, sleeves, hems and their double
 * stitches, drawn from the same pattern the cloth was cut from (adult M, inches,
 * y down from the shoulder). Front on the left half, back on the right.
 */
type Point = readonly [number, number];

/** The map covers this many inches: from -15.5 to 15.5 across, from 0 to 31 down. */
export const SEAMS = { left: -15.5, side: 31 } as const;
const PIXELS = 1024;

const NECK: Record<"front" | "back", readonly Point[]> = {
  front: [[4.35, 0.1], [3.75, 2.4], [2, 3.85], [0, 4.02]],
  back: [[4.35, 0.1], [3.1, 1.45], [1.4, 1.66], [0, 1.66]],
};
/** Right half; the left is its mirror. */
const LINES: { at: readonly Point[]; stitched?: number }[] = [
  { at: [[9.2, 1.55], [9.75, 4.5], [10.05, 7.5], [10.15, 10]] },
  { at: [[14.42, 7.24], [13.36, 8.62], [12.1, 9.86], [10.72, 10.74]], stitched: 0.24 },
  { at: [[10.1, 28.05], [6, 28.4], [2, 28.5], [0, 28.5]], stitched: -0.24 },
];

export function drawSeams(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = PIXELS * 2;
  canvas.height = PIXELS;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "rgb(128 128 128)";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  const scale = PIXELS / SEAMS.side;

  (["front", "back"] as const).forEach((side, k) => {
    const curve = ([a, b, c, d]: readonly Point[], mirror: number, dy = 0) => {
      pen.beginPath();
      pen.moveTo(a[0] * mirror, a[1] + dy);
      pen.bezierCurveTo(b[0] * mirror, b[1] + dy, c[0] * mirror, c[1] + dy, d[0] * mirror, d[1] + dy);
    };
    const line = (wide: number, grey: number, dash: number[] = []) => {
      pen.lineWidth = wide;
      pen.strokeStyle = `rgb(${grey} ${grey} ${grey})`;
      pen.setLineDash(dash);
      pen.stroke();
    };
    pen.setTransform(scale, 0, 0, scale, k * PIXELS - SEAMS.left * scale, 0);
    for (const mirror of [1, -1]) {
      // The ribbed collar stands a little higher than the cloth it is sewn to.
      const neck = NECK[side];
      curve(neck, mirror);
      line(0.34, 138);
      curve(neck, mirror);
      line(0.09, 78);
      curve(neck, mirror, 0.24);
      line(0.05, 104, [0.14, 0.08]);
      for (const { at, stitched } of LINES) {
        curve(at, mirror);
        line(stitched ? 0.05 : 0.09, stitched ? 100 : 80, stitched ? [0.14, 0.08] : []);
        if (!stitched) continue;
        curve(at, mirror, stitched);
        line(0.05, 100, [0.14, 0.08]);
      }
    }
  });
  return canvas;
}
