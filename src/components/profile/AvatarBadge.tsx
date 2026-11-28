import React from "react";
import { Award, Shield, Trophy, Zap } from "lucide-react";

export const AVATAR_IDS = [
  "shield-mint",
  "ball-navy",
  "bolt-mint",
  "trophy-white",
  "pitch-tactical",
  "captain-armband",
] as const;

export type AvatarId = (typeof AVATAR_IDS)[number];

export function AvatarBadge({
  avatarId,
  size = "md",
}: {
  avatarId?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const dim =
    size === "sm"
      ? "h-8 w-8 text-xs"
      : size === "lg"
      ? "h-14 w-14 text-lg"
      : "h-10 w-10 text-sm";

  const iconCls =
    size === "sm" ? "h-4 w-4" : size === "lg" ? "h-7 w-7" : "h-5 w-5";

  switch (avatarId) {
    case "ball-navy":
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-kwikz-mint bg-kwikz-navy text-kwikz-mint ${dim}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className={iconCls} fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <polygon points="12,7 16,10 14.5,15 9.5,15 8,10" />
          </svg>
        </span>
      );
    case "bolt-mint":
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-kwikz-navy bg-kwikz-mint text-kwikz-navy ${dim}`}
          aria-hidden="true"
        >
          <Zap className={iconCls} />
        </span>
      );
    case "trophy-white":
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-kwikz-navy bg-kwikz-white text-kwikz-navy ${dim}`}
          aria-hidden="true"
        >
          <Trophy className={iconCls} />
        </span>
      );
    case "pitch-tactical":
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-xl border-2 border-kwikz-mint bg-kwikz-navy text-kwikz-white ${dim}`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className={iconCls} fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="12" y1="4" x2="12" y2="20" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </span>
      );
    case "captain-armband":
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-kwikz-navy bg-kwikz-mint font-display font-extrabold tracking-tight text-kwikz-navy ${dim}`}
          aria-hidden="true"
        >
          <Award className={iconCls} />
        </span>
      );
    case "shield-mint":
    default:
      return (
        <span
          className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-kwikz-mint bg-kwikz-navy text-kwikz-mint ${dim}`}
          aria-hidden="true"
        >
          <Shield className={iconCls} />
        </span>
      );
  }
}
