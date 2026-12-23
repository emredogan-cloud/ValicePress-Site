/** The files of the window on /about, made by `scripts/about/build-about-media.mjs`. */
export const DRAWING = "/images/about/rose-window-drawing.svg";
export const ROSE_WIDTHS = [480, 800, 1120, 1440] as const;

export const roseWindow = (light: "day" | "night") => ROSE_WIDTHS.map((w) => `/images/about/rose-window-${light}-${w}.avif ${w}w`).join(", ");

/** 272 times the millimetre of `about.module.css`; on the finest screens, all of them phones, a little over two pixels to a point is enough. */
export const ROSE_SIZES = "(min-width: 960px) min(45.7vw, calc(90svh - 123px)), (min-width: 576px) 517px, (min-resolution: 2.5dppx) 65vw, 90vw";
