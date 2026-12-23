import { Star } from "lucide-react";

/** A rating as stars: `value` out of five, rounded to whole ones; the exact number is said aloud. */
export function StarRating({ value }: { value: number }) {
  const filled = Math.round(Math.max(0, Math.min(value, 5)));
  return (
    <span role="img" aria-label={`${value.toFixed(1)} out of 5 stars`} className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden className={`h-5 w-5 ${n <= filled ? "fill-glow text-glow" : "fill-transparent text-ink/45"}`} strokeWidth={1.6} />
      ))}
    </span>
  );
}
