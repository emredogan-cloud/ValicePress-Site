import type { ReactNode } from "react";

import { StarRating } from "@/components/book-detail/star-rating";
import type { ReviewItem } from "@/lib/db/queries/reviews";

import { HEADING, SECTION, SMALL_HEADING } from "./look";

/** What readers have written, on the server so that it can be found, and the form to add to it. */
export function Reviews({ reviews, rating, children }: { reviews: readonly ReviewItem[]; rating: { count: number; average: number | null }; children: ReactNode }) {
  return (
    <section id="reviews" aria-labelledby="reviews-heading" className={`${SECTION} grid gap-x-[clamp(2rem,6vw,7rem)] gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]`}>
      <div>
        <h2 id="reviews-heading" className={HEADING}>
          What readers say
        </h2>
        {rating.count > 0 && rating.average !== null && (
          <p className="mt-4 flex items-center gap-3">
            <StarRating value={rating.average} />
            {rating.average.toFixed(1)} from {rating.count} {rating.count === 1 ? "review" : "reviews"}
          </p>
        )}
        {reviews.length === 0 ? (
          <p className="mt-4 text-[1.125rem] leading-[1.55]">Nobody has written about this book here yet.</p>
        ) : (
          <ul className="mt-6">
            {reviews.map((r) => (
              <li key={r.id} className="border-t border-ink/25 py-5">
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <StarRating value={r.rating} />
                  <b>{r.authorName}</b>
                  <time dateTime={r.createdAt.toISOString()} className="text-ink-mid">
                    {r.createdAt.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
                  </time>
                </p>
                {r.body && <p className="mt-2 max-w-[62ch] text-pretty text-[1.125rem] leading-[1.6]">{r.body}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className={SMALL_HEADING}>Write a review</h3>
        {children}
      </div>
    </section>
  );
}
