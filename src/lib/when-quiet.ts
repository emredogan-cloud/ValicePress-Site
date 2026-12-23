/** When a page may fetch something heavy, and whether it should at all. */

const DATA_SAVER = "(prefers-reduced-data: reduce)";

type NavigatorWithData = Navigator & { connection?: { saveData?: boolean } };

export function wantsLessData(): boolean {
  return Boolean((navigator as NavigatorWithData).connection?.saveData) || window.matchMedia(DATA_SAVER).matches;
}

/** Runs after the page's own work: loaded, then idle. Returns a function that calls it off. */
export function whenQuiet(run: () => void): () => void {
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
