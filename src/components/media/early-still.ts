import { ROSE_SIZES, roseWindow } from "@/components/about/rose-window-files";
import { LEDGE_FILES, TALL } from "@/components/home/ledge/ledge-rooms";
import { LIGHT_SCRIPT } from "@/lib/light";

/**
 * Asks for the first picture of the two pages that open with a large one: the right one
 * of the ledge's four stills on the home page, the window on /about, as soon as the
 * page's first bytes are here.
 *
 * It stands in the root layout's head (`src/app/layout.tsx`) as an async inline
 * module, in front of the script that sets the light. An ordinary inline script
 * waits for every style sheet above it and holds the parser while it waits, so
 * nothing below it can ask for anything: on a slow phone the still left a second
 * later than it had to. An async module is held back by nothing.
 *
 * The light is not set yet when it runs, so it works it out itself. The addresses are the
 * ones the page's own `<picture>` asks for, so nothing is fetched twice; a browser that
 * does not know AVIF, or a preload with several widths, leaves the second one alone.
 */
export const EARLY_STILL_SCRIPT = `(function(p){if(p!=="/"&&p!=="/about")return;${LIGHT_SCRIPT};try{var d=document,l=d.createElement("link"),n=d.documentElement.getAttribute("data-light")==="night";l.rel="preload";l.as="image";l.fetchPriority="high";if(p==="/")l.href="${LEDGE_FILES}/"+(n?"night":"day")+(matchMedia("${TALL}").matches?"-tall":"")+".webp";else{l.type="image/avif";l.imageSizes="${ROSE_SIZES}";l.imageSrcset="${roseWindow("day")}".replace(/-day-/g,n?"-night-":"-day-")}d.head.appendChild(l)}catch(e){}})(location.pathname)`;
