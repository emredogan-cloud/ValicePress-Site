import styles from "./shirts.module.css";

export interface DrawingPicture {
  /** "Back", "Front"; nothing where there is only one. */
  label?: string;
  alt: string;
  src: string;
  small: string;
  width: number;
  height: number;
}

/**
 * The drawing alone, large. The browser's own popover: it opens without script, closes
 * with Escape or a click beside it, and its pictures are fetched only when it opens.
 */
export function Drawing({ id, name, text, pictures }: { id: string; name: string; text: string; pictures: readonly DrawingPicture[] }) {
  return (
    <>
      <button type="button" popoverTarget={id} className={styles.look}>
        See the drawing<span className="sr-only">{`: ${name}`}</span>
      </button>
      <div id={id} popover="auto" role="dialog" aria-label={`${name}, the drawing`} className={styles.sheet}>
        <div className={styles.sheets} data-two={pictures.length > 1 || undefined}>
          {pictures.map((p) => (
            <figure key={p.src}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 5:6 WebP made at 600 and 1200 px by scripts/studio */}
              <img
                src={p.small}
                srcSet={`${p.small} 600w, ${p.src} ${p.width}w`}
                sizes={pictures.length > 1 ? "(min-width: 760px) min(44vw, 66svh), 88vw" : "min(88vw, 66svh)"}
                width={p.width}
                height={p.height}
                alt={p.alt}
                loading="lazy"
                decoding="async"
              />
              {p.label && <figcaption>{p.label}</figcaption>}
            </figure>
          ))}
        </div>
        <div className={styles.about}>
          <p>{text}</p>
          <button type="button" popoverTarget={id} popoverTargetAction="hide" autoFocus>
            Close
          </button>
        </div>
      </div>
    </>
  );
}
