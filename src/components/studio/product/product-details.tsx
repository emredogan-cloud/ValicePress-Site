import { BackOnItsShelf } from "@/components/studio/wall/studio-wall";
import { IMAGE_KIND_LABEL, STUDIO, STUDIO_CAD_LINE, type StudioProduct } from "@/lib/studio";
import type { StudioModel } from "@/lib/studio-models";

const SECTION = "px-[var(--gutter)] py-[clamp(2.4rem,5vw,4.6rem)]";
const HEADING = "font-serif text-[clamp(1.7rem,2.7vw,2.6rem)] font-semibold leading-[1.1] tracking-[-0.015em]";
const LIST = "mt-4 grid max-w-[62ch] gap-3 leading-[1.5]";

/** Everything after the first screen of a product page. Server Component. */
export function ProductDetails({ product, model, kind }: { product: StudioProduct; model?: StudioModel; kind: string }) {
  const table = Boolean(model && model.pieces.length > 1);
  const formats = STUDIO.printedFormats.filter((f) => product.links.some((l) => l.label === f.label));

  return (
    <>
      <section className={`${SECTION} grid gap-x-[clamp(2rem,6vw,7rem)] gap-y-10 bg-ground-deep/45 md:grid-cols-2`} aria-label="About this product">
        <div>
          <h2 className={HEADING}>{kind}</h2>
          <p className="mt-4 max-w-[62ch] text-[1.125rem] leading-[1.55]">{product.summary}</p>
          {product.notes.map((note) => (
            <p key={note} className="mt-4 max-w-[62ch] leading-[1.55] text-ink-mid">
              {note}
            </p>
          ))}
        </div>
        {product.includes.length > 0 && (
          <div>
            <h2 className={HEADING}>In the download</h2>
            <ul className={LIST}>
              {product.includes.map((item) => (
                <li key={item} className="border-t border-ink/25 pt-3">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}
        {formats.length > 0 && (
          <div>
            <h2 className={HEADING}>What it comes as</h2>
            <ul className={LIST}>
              {formats.map((f) => (
                <li key={f.label} className="border-t border-ink/25 pt-3">
                  <b>{f.label}.</b> {f.text}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {model && table && (
        <section className={SECTION} aria-labelledby="pieces-heading">
          <h2 id="pieces-heading" className={HEADING}>
            Every piece, in numbers
          </h2>
          {/* One table for a wide window; on a phone each row becomes a short paragraph of its own. */}
          <table className="mt-5 w-full border-collapse text-left leading-[1.45] max-md:block">
            <thead className="text-ink-mid max-md:sr-only">
              <tr>
                <th scope="col" className="py-2 pr-6 font-normal">
                  Piece
                </th>
                <th scope="col" className="py-2 pr-6 font-normal">
                  Size in mm
                </th>
                <th scope="col" className="py-2 pr-6 font-normal">
                  Filament, print time
                </th>
                <th scope="col" className="py-2 font-normal">
                  What to know
                </th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {model.pieces.map((piece) => (
                <tr key={piece.name} className="border-t border-ink/25 align-top max-md:block max-md:py-3">
                  <th scope="row" className="py-3 pr-6 font-bold max-md:block max-md:p-0">
                    {piece.name}
                  </th>
                  <td className="py-3 pr-6 md:whitespace-nowrap max-md:block max-md:p-0">{piece.size}</td>
                  <td className="py-3 pr-6 md:whitespace-nowrap max-md:block max-md:p-0">{piece.takes}</td>
                  <td className="max-w-[60ch] py-3 text-ink-mid max-md:block max-md:p-0">{piece.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 max-w-[70ch] leading-[1.5] text-ink-mid">
            Filament and time are PrusaSlicer&rsquo;s own estimates with the settings in the project files, at its default speeds. A fast printer needs less.
          </p>
        </section>
      )}

      {product.images.length > 0 && (
        <section className={`${SECTION} ${table ? "pt-0" : ""}`} aria-labelledby="pictures-heading">
          <h2 id="pictures-heading" className={HEADING}>
            Pictures
          </h2>
          <ul className="mt-5 grid gap-x-[clamp(1rem,2vw,2rem)] gap-y-7 md:grid-cols-2">
            {product.images.map((img) => (
              <li key={img.src}>
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 4:3 WebP made at 800 and 1600 px by scripts/studio */}
                  <img
                    src={img.small}
                    srcSet={`${img.small} 800w, ${img.src} ${img.width}w`}
                    sizes="(min-width: 768px) 45vw, 92vw"
                    width={img.width}
                    height={img.height}
                    alt={img.alt}
                    loading="lazy"
                    decoding="async"
                    className="h-auto w-full rounded-[3px_3px_26px_3px]"
                  />
                  <figcaption className="mt-2 text-ink-mid">{IMAGE_KIND_LABEL[img.kind]}</figcaption>
                </figure>
              </li>
            ))}
            {product.video && (
              <li>
                <figure>
                  <video
                    src={product.video.src}
                    poster={product.video.poster}
                    width={product.video.width}
                    height={product.video.height}
                    controls
                    muted
                    loop
                    playsInline
                    preload="none"
                    aria-label={`${product.name} turning on its axis, a short film without sound`}
                    className="h-auto w-full rounded-[3px_3px_26px_3px]"
                  />
                  <figcaption className="mt-2 text-ink-mid">Rendered film, no sound</figcaption>
                </figure>
              </li>
            )}
          </ul>
        </section>
      )}

      <section className={`${SECTION} border-t border-ink/20`} aria-label="How it is made">
        <p className="max-w-[72ch] leading-[1.55] text-ink-mid">
          {model
            ? `${STUDIO_CAD_LINE} ${product.slicer ?? ""} That is a check in the slicer, not a promise for every printer. The 3D view is a thinned copy of the file; the pictures are renders and labelled mockups, never photographs of a print. The files are for personal use; each listing states its license.`
            : "The pictures are artwork previews and labelled mockups, not photographs. Each listing shows the current price, the sizes and the delivery times."}
        </p>
      </section>

      <BackOnItsShelf slug={product.slug} />
    </>
  );
}
