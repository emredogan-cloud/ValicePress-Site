"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import { Camera, Pencil } from "lucide-react";

/**
 * Client profile actions for the settings page (Issue 7).
 *
 * Root cause fixed: the "Edit profile" CTA used to hard-link to
 * `/account/library` (wrong). Profile management — including avatar upload —
 * is Clerk's responsibility (ADR-8), so both the avatar and the button now
 * open Clerk's hosted `UserProfile` modal via `openUserProfile()`. That modal
 * is where the user changes their photo, name, email, and password.
 *
 * Rules-of-hooks safety mirrors `<CinematicHeader>`'s AccountSlot: when Clerk
 * isn't configured (local dev before `vercel env pull`) the components render
 * static fallbacks and never call Clerk hooks.
 */

const CLERK_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
);

const AVATAR_BOX =
  "relative flex h-20 w-20 items-center justify-center rounded-full sm:h-24 sm:w-24";
const AVATAR_SHADOW =
  "inset 0 1px 0 rgba(255,255,255,0.08), 0 0 0 1px rgb(var(--vp-glow)/0.12), 0 12px 24px -8px rgba(0,0,0,0.6)";

export function ProfileAvatar({ initial }: { initial: string }) {
  if (!CLERK_CONFIGURED) return <AvatarFallback initial={initial} />;
  return <ClerkAvatar initial={initial} />;
}

function AvatarFallback({ initial }: { initial: string }) {
  return (
    <div
      className={`home-avatar-gradient font-serif text-[28px] font-medium text-on-glow ${AVATAR_BOX}`}
      style={{ boxShadow: AVATAR_SHADOW }}
    >
      {initial}
    </div>
  );
}

function ClerkAvatar({ initial }: { initial: string }) {
  const { user, isLoaded } = useUser();
  const { openUserProfile } = useClerk();
  const hasImage = isLoaded && user?.hasImage;

  return (
    <button
      type="button"
      onClick={() => openUserProfile()}
      aria-label="Change profile photo"
      className={`group overflow-hidden ${AVATAR_BOX} ${
        hasImage ? "" : "home-avatar-gradient"
      }`}
      style={{ boxShadow: AVATAR_SHADOW }}
    >
      {hasImage ? (
        // Rendered as a CSS background (not <img>) so we avoid the
        // next/image remote-pattern allowlist for Clerk-hosted avatar URLs.
        <span
          role="img"
          aria-label="Your profile photo"
          className="h-full w-full rounded-full bg-cover bg-center"
          style={{ backgroundImage: `url("${user!.imageUrl}")` }}
        />
      ) : (
        <span className="font-serif text-[28px] font-medium text-on-glow">
          {initial}
        </span>
      )}

      {/* Hover overlay — "change photo" affordance */}
      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <Camera aria-hidden className="h-5 w-5 text-white" strokeWidth={1.8} />
      </span>
    </button>
  );
}

export function EditProfileButton() {
  if (!CLERK_CONFIGURED) {
    return (
      <span
        aria-disabled="true"
        className="inline-flex h-10 cursor-not-allowed items-center gap-2 rounded-full border border-ink/[0.06] bg-ink/[0.02] px-4 text-sm font-medium tracking-tight text-fg-fade"
        title="Profile editing requires the auth provider to be configured"
      >
        <Pencil aria-hidden className="h-3.5 w-3.5" />
        Edit profile
      </span>
    );
  }
  return <ClerkEditButton />;
}

function ClerkEditButton() {
  const { openUserProfile } = useClerk();
  return (
    <button
      type="button"
      onClick={() => openUserProfile()}
      className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/[0.1] bg-ink/[0.03] px-4 text-sm font-medium tracking-tight text-fg-mid transition-all hover:-translate-y-0.5 hover:border-glow/40 hover:bg-glow/8 hover:text-fg-hi hover:shadow-[0_8px_18px_-6px_rgb(var(--vp-glow)/0.3)]"
    >
      <Pencil aria-hidden className="h-3.5 w-3.5" />
      Edit profile
    </button>
  );
}
