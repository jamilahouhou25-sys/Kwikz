import React from "react";

interface KwikzLogoProps {
  /** Display width class or responsive sizing; aspect ratio 398:158 is reserved automatically */
  className?: string;
  /** Set true in Hero for priority loading */
  priority?: boolean;
  /** If placed over a dark surface, renders inside a pure white pill container per brand guidelines */
  onDarkSurface?: boolean;
  /** Semantic size preset */
  size?: "nav" | "hero" | "badge";
}

const SIZE_CLASSES: Record<NonNullable<KwikzLogoProps["size"]>, string> = {
  nav: "w-[104px] sm:w-[118px]",
  hero: "w-[260px] sm:w-[340px] md:w-[400px]",
  badge: "w-[96px]",
};

/**
 * Displays the official Kwikz brand logo (/brand/kwikz-logo.jpeg, 512x512)
 * without modifying or recoloring the source asset.
 * Display crop focuses on x=67..465, y=177..335 (398x158, ratio ~2.52:1)
 * so the wordmark, mint accent lines, football and lightning bolt fit intact
 * with zero visible border or seam on pure #FFFFFF.
 */
export function KwikzLogo({
  className = "",
  priority = false,
  onDarkSurface = false,
  size = "nav",
}: KwikzLogoProps) {
  const frame = (
    <span
      dir="ltr"
      className={`relative block overflow-hidden bg-kwikz-white select-none ${SIZE_CLASSES[size]} ${className}`}
      style={{ aspectRatio: "398 / 158" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/kwikz-logo.jpeg"
        alt="Kwikz"
        width={512}
        height={512}
        decoding={priority ? "sync" : "async"}
        fetchPriority={priority ? "high" : "auto"}
        loading="eager"
        draggable={false}
        className="block max-w-none pointer-events-none"
        style={{
          width: "128.6432%",
          height: "auto",
          transform: "translate(-13.0859%, -34.5703%)",
        }}
      />
    </span>
  );

  if (onDarkSurface) {
    return (
      <span className="inline-flex items-center justify-center rounded-xl bg-kwikz-white px-3 py-1.5 shadow-sm">
        {frame}
      </span>
    );
  }

  return frame;
}
