"use client";

import { SignInButton, useUser } from "@clerk/nextjs";
import { Star } from "lucide-react";
import { useState, useTransition } from "react";

import { submitReview } from "@/app/books/[slug]/actions";

import { MAIN_BUTTON, SECOND_BUTTON } from "./look";

/**
 * The form for a review on a book's page.
 *   - Sign-in may be missing (a preview, a developer's machine): the outer component looks
 *     at a constant, and only the inner one asks who is signed in.
 *   - The server action (`submitReview`) decides who may write; the page never does.
 *   - The stars are pressed buttons, an error is an alert and a success a status.
 */

const CLERK_ENABLED = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

const MAX_BODY_LENGTH = 4000;

interface ReviewFormProps {
  slug: string;
  bookId: string;
}

export function ReviewForm(props: ReviewFormProps) {
  if (!CLERK_ENABLED) {
    return <p className="mt-3 leading-[1.5] text-ink-mid">Reviews need an account, and signing in is not set up on this copy of the site.</p>;
  }
  return <SignedInForm {...props} />;
}

function SignedInForm({ slug, bookId }: ReviewFormProps) {
  const { isLoaded, isSignedIn } = useUser();
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!isLoaded) {
    return <div className="mt-3 h-28" aria-hidden />;
  }
  if (!isSignedIn) {
    return (
      <div className="mt-3">
        <p className="leading-[1.5]">Sign in to say what you thought of it.</p>
        <div className="mt-4">
          <SignInButton mode="modal">
            <button type="button" className={`${SECOND_BUTTON} cursor-pointer`}>
              Sign in to review
            </button>
          </SignInButton>
        </div>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (rating === 0) {
      setError("Please choose a rating before submitting.");
      setSuccess(false);
      return;
    }
    startTransition(async () => {
      const result = await submitReview({
        slug,
        bookId,
        rating,
        body: body.trim() ? body : null,
      });
      if (result.ok) {
        setError(null);
        setSuccess(true);
      } else {
        setError(result.error);
        setSuccess(false);
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 grid gap-5">
      <fieldset disabled={pending}>
        <legend className="font-bold">Your rating</legend>
        <div className="mt-1 flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} star${n === 1 ? "" : "s"}`} aria-pressed={rating === n} onClick={() => setRating(n)} className="flex h-11 w-11 cursor-pointer items-center justify-center">
              <Star aria-hidden strokeWidth={1.6} className={`h-7 w-7 ${n <= rating ? "fill-glow text-glow" : "fill-transparent text-ink/55"}`} />
            </button>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="review-body" className="font-bold">
          Your review <span className="font-normal text-ink-mid">if you like</span>
        </label>
        <textarea
          id="review-body"
          name="body"
          rows={5}
          maxLength={MAX_BODY_LENGTH}
          value={body}
          onChange={(e) => setBody(e.currentTarget.value)}
          disabled={pending}
          aria-describedby="review-length"
          className="mt-1.5 block w-full rounded-[3px_3px_14px_3px] bg-panel/60 px-4 py-3 leading-[1.5] text-ink shadow-[inset_0_0_0_1px_rgb(var(--vp-ink)/0.45)] disabled:opacity-60"
        />
        <p id="review-length" className="mt-1.5 tabular-nums text-ink-mid">
          {body.length.toLocaleString("en-US")} of {MAX_BODY_LENGTH.toLocaleString("en-US")} characters
        </p>
      </div>

      {error && (
        <p role="alert" className="border-l-4 border-[rgb(var(--vp-ruby))] pl-4 leading-[1.5]">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="border-l-4 border-glow pl-4 leading-[1.5]">
          Thank you. Your review is published and will be on this page the next time it loads.
        </p>
      )}

      <div>
        <button type="submit" disabled={pending} className={`${MAIN_BUTTON} cursor-pointer disabled:cursor-not-allowed disabled:opacity-70`}>
          {pending ? "Sending" : success ? "Update the review" : "Publish the review"}
        </button>
      </div>
    </form>
  );
}
