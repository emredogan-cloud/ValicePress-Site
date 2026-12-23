/** The measures and the type every section of a book's page shares, as on a product's page (`product-details.tsx`). */
export const SECTION = "scroll-mt-20 px-[var(--gutter)] py-[clamp(2.6rem,5vw,4.8rem)]";
export const HEADING = "font-serif text-[clamp(1.7rem,2.7vw,2.6rem)] font-semibold leading-[1.1] tracking-[-0.015em] text-balance";
export const SMALL_HEADING = "font-serif text-[clamp(1.35rem,1.7vw,1.65rem)] font-semibold leading-[1.15] tracking-[-0.01em] text-balance";
export const TEXT = "max-w-[66ch] text-[1.125rem] leading-[1.6] text-pretty";
export const LINK = "underline decoration-1 underline-offset-[0.26em] hover:decoration-2";

const BUTTON = "inline-flex min-h-12 items-center justify-center rounded-[3px_3px_14px_3px] px-6 text-[1.0625rem] font-bold leading-tight transition-colors";
/** The one thing to do. */
export const MAIN_BUTTON = `${BUTTON} bg-ink text-on-ink hover:bg-ink-mid`;
/** The same thing said more quietly, or something else. */
export const SECOND_BUTTON = `${BUTTON} shadow-[inset_0_0_0_2px_rgb(var(--vp-ink)/0.55)] hover:shadow-[inset_0_0_0_2px_rgb(var(--vp-ink))] hover:bg-ink/10`;
