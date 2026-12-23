import { LIGHT_SCRIPT } from "@/lib/light";

import { LEDGE_FILES, TALL } from "./ledge-rooms";

/**
 * Asks for the home page's first picture, the right one of the ledge's four stills,
 * as soon as the page's first bytes are here.
 *
 * It stands in the root layout's head (`src/app/layout.tsx`) as an async inline
 * module, in front of the script that sets the light. An ordinary inline script
 * waits for every style sheet above it and holds the parser while it waits, so
 * nothing below it can ask for anything: on a slow phone the still left a second
 * later than it had to. An async module is held back by nothing.
 *
 * The light is not set yet when it runs, so it works it out itself.
 */
export const EARLY_STILL_SCRIPT = `if(location.pathname==="/"){${LIGHT_SCRIPT};(function(){try{var d=document,l=d.createElement("link");l.rel="preload";l.as="image";l.fetchPriority="high";l.href="${LEDGE_FILES}/"+(d.documentElement.getAttribute("data-light")==="night"?"night":"day")+(matchMedia("${TALL}").matches?"-tall":"")+".webp";d.head.appendChild(l)}catch(e){}})()}`;
