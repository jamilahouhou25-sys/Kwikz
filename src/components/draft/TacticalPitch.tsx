"use client";

import React from "react";
import { Plus } from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";
import type { FormationDefinition, PlayerCardItem } from "@/lib/game-engine/types";
import { DraftCard } from "./DraftCard";

interface TacticalPitchProps {
  formation: FormationDefinition;
  picks: Record<number, PlayerCardItem>;
  activeSlotIndex?: number | null;
  captainSlotIndex?: number | null;
  mode: "picking" | "captain" | "readonly";
  recentlyLockedSlot?: number | null;
  onSlotClick?: (slotIndex: number) => void;
}

export function TacticalPitch({
  formation,
  picks,
  activeSlotIndex = null,
  captainSlotIndex = null,
  mode,
  recentlyLockedSlot = null,
  onSlotClick,
}: TacticalPitchProps) {
  const { locale } = useKwikz();

  return (
    <div
      dir="ltr"
      data-testid="tactical-pitch"
      className="relative w-full overflow-hidden rounded-2xl border-2 border-[var(--kwikz-white-24)] bg-kwikz-navy shadow-xl"
      style={{ aspectRatio: "4 / 5" }}
    >
      {/* Crisp white tactical field lines */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 500"
        className="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
      >
        <defs>
          <radialGradient id="kwikz-pitch-light" cx="50%" cy="40%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#0B1640" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="500" fill="url(#kwikz-pitch-light)" />
        {/* Outer touchline */}
        <rect
          x="16"
          y="16"
          width="368"
          height="468"
          rx="4"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.32"
          strokeWidth="2"
        />
        {/* Halfway line & center circle */}
        <line
          x1="16"
          y1="250"
          x2="384"
          y2="250"
          stroke="#FFFFFF"
          strokeOpacity="0.28"
          strokeWidth="2"
        />
        <circle
          cx="200"
          cy="250"
          r="46"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.28"
          strokeWidth="2"
        />
        <circle cx="200" cy="250" r="3" fill="#FFFFFF" fillOpacity="0.45" />
        {/* Top penalty box */}
        <rect
          x="110"
          y="16"
          width="180"
          height="74"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.28"
          strokeWidth="2"
        />
        <rect
          x="155"
          y="16"
          width="90"
          height="28"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.24"
          strokeWidth="1.5"
        />
        <path
          d="M 160 90 A 42 42 0 0 0 240 90"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.25"
          strokeWidth="2"
        />
        {/* Bottom penalty box */}
        <rect
          x="110"
          y="410"
          width="180"
          height="74"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.28"
          strokeWidth="2"
        />
        <rect
          x="155"
          y="456"
          width="90"
          height="28"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.24"
          strokeWidth="1.5"
        />
        <path
          d="M 160 410 A 42 42 0 0 1 240 410"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.25"
          strokeWidth="2"
        />
      </svg>

      {/* 11 Tactical Slots */}
      {formation.slots.map((slot) => {
        const picked = picks[slot.slotIndex];
        const isActive = activeSlotIndex === slot.slotIndex;
        const isCap = captainSlotIndex === slot.slotIndex;
        const justLanded = recentlyLockedSlot === slot.slotIndex;

        return (
          <div
            key={slot.slotIndex}
            style={{
              left: `${slot.xPercent}%`,
              top: `${slot.yPercent}%`,
              transform: "translate(-50%, -50%)",
            }}
            className={`absolute ${isCap || isActive ? "z-20" : "z-10"}`}
          >
            {picked ? (
              <div className={justLanded ? "kwikz-pitch-land" : ""}>
                <DraftCard
                  card={picked}
                  compact
                  isCaptain={isCap}
                  selected={isCap && mode === "captain"}
                  disabled={mode === "readonly" || mode === "picking"}
                  onClick={
                    mode === "captain" && onSlotClick
                      ? () => onSlotClick(slot.slotIndex)
                      : undefined
                  }
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onSlotClick?.(slot.slotIndex)}
                disabled={mode !== "picking"}
                aria-label={`${slot.label[locale]} (${slot.slotCode})`}
                data-testid={`pitch-slot-${slot.slotIndex}`}
                className={`kwikz-interactive flex min-h-[48px] min-w-[56px] flex-col items-center justify-center rounded-xl border-2 px-2 py-1.5 text-center shadow-md sm:min-w-[68px] sm:py-2 ${
                  isActive
                    ? "border-kwikz-mint bg-kwikz-mint text-kwikz-navy ring-2 ring-kwikz-white"
                    : "border-[var(--kwikz-white-65)] bg-[var(--kwikz-navy-92)] text-kwikz-white hover:border-kwikz-mint hover:bg-kwikz-navy-surface"
                }`}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span className="mt-0.5 text-[11px] font-extrabold tracking-wide">
                  {slot.slotCode}
                </span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
