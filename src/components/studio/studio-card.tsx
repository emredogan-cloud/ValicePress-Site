"use client";

import { ChevronDown, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

import { StudioOutboundLink } from "@/components/studio/studio-outbound-link";
import { connectionIsExpensive } from "@/lib/connection";
import {
  IMAGE_KIND_LABEL,
  PLATFORM_NAME,
  STUDIO_CAD_LINE,
  studioLinkText,
  type StudioImage,
  type StudioProduct,
} from "@/lib/studio";

/*
 * A studio product as a card that opens in place.
 *
 * DISCLOSURE. The "Details and shops" button owns the panel (aria-expanded,
 * aria-controls; its words stay the same and the chevron turns); the panel is `hidden` while closed, so its pictures are not
 * fetched and its links are not in the tab order. Opening keeps focus on the
 * button (the panel follows it in reading order); Escape anywhere in the card,
 * or the panel's Close button, closes it and puts focus back on the button.
 *
 * HOVER LOOP. A design has a few seconds of its turntable render as a muted
 * loop. Nothing about it is in the page until it is wanted: the <video> is
 * created on the first hover (mouse or pen) — or, on a device that cannot
 * hover, when the card is opened — with preload="none". It plays while the
 * pointer is over the card and the card is near the screen
 * (IntersectionObserver), and pauses and rewinds when the pointer leaves, the
 * card closes or scrolls away. With reduced motion asked for, or Save-Data /
 * a slow connection, no video is created: the card keeps its still render.
 */

function mediaQueryStore(query: string) {
  return {
    subscribe(onChange: () => void) {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    read() {
      return typeof window !== "undefined" && Boolean(window.matchMedia) && window.matchMedia(query).matches;
    },
  };
}

const motionStore = mediaQueryStore("(prefers-reduced-motion: reduce)");
const noHoverStore = mediaQueryStore("(hover: none)");
const serverFalse = () => false;
const neverChanges = () => () => {};

const GROUP_EYEBROW: Record<StudioProduct["group"], string> = {
  designs: "3D print files",
  art: "Printable wall art",
  printed: "Printed to order",
};

/** `srcset` for a 4:3 picture made at 800 and 1600 px. */
function srcSet(img: StudioImage) {
  return `${img.small} 800w, ${img.src} ${img.width}w`;
}

function KindLabel({ kind, className = "" }: { kind: StudioImage["kind"]; className?: string }) {
  return (
    <span
      className={`pointer-events-none inline-flex items-center rounded-full bg-[rgba(12,10,8,0.72)] px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#f1e3c0] backdrop-blur-sm ${className}`}
    >
      {IMAGE_KIND_LABEL[kind]}
    </span>
  );
}

export interface StudioCardProps {
  product: StudioProduct;
  /** The formats a printed product comes in ("Poster", "Tote bag"), said under "Formats". */
  formats?: { label: string; text: string }[];
  /** A card in the first row: its picture loads straight away. */
  eager?: boolean;
}

export function StudioCard({ product, formats = [], eager = false }: StudioCardProps) {
  const uid = useId();
  const panelId = `${uid}-details`;
  const titleId = `${uid}-title`;
  const [open, setOpen] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [near, setNear] = useState(false);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoVisible, setVideoVisible] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const reduced = useSyncExternalStore(motionStore.subscribe, motionStore.read, serverFalse);
  const noHover = useSyncExternalStore(noHoverStore.subscribe, noHoverStore.read, serverFalse);
  const expensive = useSyncExternalStore(neverChanges, connectionIsExpensive, serverFalse);

  const video = product.video;
  const motionAllowed = Boolean(video) && !reduced && !expensive;
  const wantsPlay = motionAllowed && videoSrc !== null && near && (hovering || (open && noHover));

  // Near the screen or not. A loop plays only near it and pauses when its card scrolls away.
  useEffect(() => {
    if (!motionAllowed) return;
    const node = cardRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      const t = setTimeout(() => setNear(true), 0);
      return () => clearTimeout(t);
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) setNear(e.isIntersecting);
      },
      { rootMargin: "200px 0px" },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [motionAllowed]);

  // Play or pause-and-rewind the loop to match what is wanted.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (wantsPlay) {
      const p = v.play();
      // Autoplay can be refused (power saving); the still render stays.
      if (p && typeof p.catch === "function") p.catch(() => {});
    } else {
      v.pause();
      if (v.currentTime > 0) v.currentTime = 0;
    }
  }, [wantsPlay, videoSrc]);

  const attachVideo = () => {
    if (motionAllowed && video && videoSrc === null) setVideoSrc(video.src);
  };

  const onPointerEnter = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === "touch") return; // a tap is not a hover; touch plays when the card is open
    setHovering(true);
    attachVideo();
  };
  const onPointerLeave = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === "touch") return;
    setHovering(false);
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && noHover) attachVideo();
  };
  const close = () => {
    setOpen(false);
    toggleRef.current?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      close();
    }
  };

  const [hero, ...more] = product.images;
  const platforms = [...new Set(product.links.map((l) => PLATFORM_NAME[l.platform]))];
  const eyebrow = product.collection ?? GROUP_EYEBROW[product.group];
  const cardFormats = formats.filter((f) => product.links.some((l) => l.label === f.label));

  return (
    <article
      ref={cardRef}
      id={product.slug}
      aria-labelledby={titleId}
      data-open={open ? "true" : "false"}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onKeyDown={onKeyDown}
      className={`group/card relative flex scroll-mt-24 flex-col overflow-hidden rounded-[22px] border bg-[linear-gradient(180deg,#16120d_0%,#0d0b09_100%)] transition-[border-color,box-shadow,transform] duration-300 ${
        open
          ? "border-[rgba(201,162,92,0.55)] shadow-[0_40px_90px_-50px_rgba(201,162,92,0.6)]"
          : "border-[rgba(201,162,92,0.16)] hover:-translate-y-0.5 hover:border-[rgba(201,162,92,0.42)] hover:shadow-[0_30px_70px_-45px_rgba(201,162,92,0.55)]"
      }`}
    >
      {hero && (
        <div
          className="relative m-2.5 overflow-hidden rounded-[16px] bg-[#ebe8e3] ring-1 ring-[rgba(201,162,92,0.22)]"
          style={{ aspectRatio: `${hero.width} / ${hero.height}` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 4:3 WebP made at 800 and 1600 px; the
              site's image loader would hand back the same file, and srcset/sizes here pick between the two copies. */}
          <img
            src={hero.small}
            srcSet={srcSet(hero)}
            sizes="(min-width: 1280px) 410px, (min-width: 640px) 46vw, 94vw"
            width={hero.width}
            height={hero.height}
            alt={hero.alt}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
          {video && videoSrc && (
            <video
              ref={videoRef}
              src={videoSrc}
              poster={video.poster}
              width={video.width}
              height={video.height}
              muted
              loop
              playsInline
              preload="none"
              disablePictureInPicture
              disableRemotePlayback
              aria-hidden="true"
              tabIndex={-1}
              onPlaying={() => setVideoVisible(true)}
              onPause={() => setVideoVisible(false)}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${videoVisible ? "opacity-100" : "opacity-0"}`}
            />
          )}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[rgba(12,10,8,0.35)] to-transparent" />
          <KindLabel kind={hero.kind} className="absolute bottom-2.5 left-2.5" />
          {product.ledOnly && (
            <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center rounded-full bg-[rgba(201,162,92,0.92)] px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#1a1208]">
              LED candles only
            </span>
          )}
        </div>
      )}

      <div className="flex flex-1 flex-col px-5 pb-5 pt-2.5">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.3em] text-[#c9a25c]">{eyebrow}</p>
        <h3 id={titleId} className="mt-2 font-serif text-[23px] font-medium leading-[1.15] tracking-[-0.01em] text-[#f4ead2]">
          {product.name}
        </h3>
        <p className="mt-2 text-[14px] leading-relaxed text-fg-mid">{product.tagline}</p>
        <p className="mt-3 text-[12px] text-fg-soft">On {platforms.join(" · ")}</p>
        <button
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`Details and shops for ${product.name}`}
          onClick={toggle}
          className="mt-4 inline-flex min-h-11 items-center justify-between gap-3 self-stretch rounded-full border border-[rgba(201,162,92,0.38)] px-5 text-[13px] font-semibold tracking-wide text-[#f1e3c0] transition-colors hover:border-[rgba(201,162,92,0.7)] hover:bg-[rgba(201,162,92,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9a25c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0b09]"
        >
          <span>Details and shops</span>
          <ChevronDown aria-hidden className={`h-4 w-4 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      <div
        id={panelId}
        role="region"
        aria-labelledby={titleId}
        hidden={!open}
        className="border-t border-[rgba(201,162,92,0.16)] px-5 pb-6 pt-5"
      >
        {more.length > 0 && (
          <ul className="grid grid-cols-2 gap-2.5">
            {more.map((img) => (
              <li key={img.src}>
                <figure>
                  <div
                    className="relative overflow-hidden rounded-[12px] bg-[#ebe8e3] ring-1 ring-[rgba(201,162,92,0.18)]"
                    style={{ aspectRatio: `${img.width} / ${img.height}` }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
                    <img
                      src={img.small}
                      srcSet={srcSet(img)}
                      sizes="(min-width: 1280px) 200px, (min-width: 640px) 23vw, 46vw"
                      width={img.width}
                      height={img.height}
                      alt={img.alt}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  </div>
                  <figcaption className="mt-1.5 text-[11px] uppercase tracking-[0.14em] text-fg-soft">{IMAGE_KIND_LABEL[img.kind]}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        )}

        {product.summary && <p className="mt-5 text-[14.5px] leading-relaxed text-fg-mid">{product.summary}</p>}

        {product.includes.length > 0 && (
          <>
            <h4 className="mt-6 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#c9a25c]">In the download</h4>
            <ul className="mt-2.5 space-y-1.5 text-[13.5px] leading-relaxed text-fg-mid">
              {product.includes.map((item) => (
                <li key={item} className="flex gap-2.5">
                  <span aria-hidden className="mt-[0.6em] h-1 w-1 shrink-0 rotate-45 bg-[#c9a25c]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {cardFormats.length > 0 && (
          <>
            <h4 className="mt-6 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#c9a25c]">Formats</h4>
            <ul className="mt-2.5 space-y-1.5 text-[13.5px] leading-relaxed text-fg-mid">
              {cardFormats.map((f) => (
                <li key={f.label} className="flex gap-2.5">
                  <span aria-hidden className="mt-[0.6em] h-1 w-1 shrink-0 rotate-45 bg-[#c9a25c]" />
                  <span>
                    <span className="text-fg-hi">{f.label}:</span> {f.text}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        {product.notes.length > 0 && (
          <>
            <h4 className="mt-6 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#c9a25c]">Good to know</h4>
            <ul className="mt-2.5 space-y-1.5 text-[13.5px] leading-relaxed text-fg-mid">
              {product.notes.map((note) => (
                <li key={note} className="flex gap-2.5">
                  <span aria-hidden className="mt-[0.6em] h-1 w-1 shrink-0 rotate-45 bg-[#c9a25c]" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {product.group === "designs" && (
          <p className="mt-6 text-[12.5px] leading-relaxed text-fg-soft">
            {STUDIO_CAD_LINE} {product.slicer}
          </p>
        )}

        <ul className="mt-6 flex flex-wrap gap-2.5">
          {product.links.map((link) => (
            <li key={link.url} className="flex flex-col gap-1">
              <StudioOutboundLink
                href={link.url}
                product={product.slug}
                platform={link.platform}
                group={product.group}
                kind={link.kind}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[linear-gradient(180deg,#d9b866_0%,#c9a24a_100%)] px-5 text-[13px] font-semibold text-[#1a1208] shadow-[0_10px_26px_-14px_rgba(201,162,74,0.9)] transition-[filter,transform] duration-300 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1e3c0] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0b09]"
                label={studioLinkText(link, product.group)}
                context={product.name}
              />
              {link.note && <span className="px-2 text-[11.5px] text-fg-soft">{link.note}</span>}
            </li>
          ))}
        </ul>

        <button
          type="button"
          aria-label={`Close ${product.name} details`}
          onClick={close}
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[12.5px] font-medium text-fg-soft transition-colors hover:text-fg-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9a25c]"
        >
          <X aria-hidden className="h-4 w-4" />
          Close
        </button>
      </div>
    </article>
  );
}
