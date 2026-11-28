"use client";

import React from "react";
import { Award, Check, ShieldCheck } from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";
import { isStarOrLegendCard } from "@/lib/game-engine/draft";
import type { PlayerCardItem } from "@/lib/game-engine/types";

interface DraftCardProps {
  card: PlayerCardItem;
  selected?: boolean;
  locked?: boolean;
  isCaptain?: boolean;
  compact?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}

export function DraftCard({
  card,
  selected = false,
  locked = false,
  isCaptain = false,
  compact = false,
  onClick,
  disabled = false,
}: DraftCardProps) {
  const { locale, t } = useKwikz();
  const isSpecial = isStarOrLegendCard(card);
  const playerName = card.name[locale];

  if (compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={`kwikz-interactive group relative flex w-[76px] flex-col items-center rounded-xl border-2 bg-kwikz-white p-1.5 text-center text-kwikz-navy shadow-md sm:w-[96px] sm:p-2 ${
          selected
            ? "border-kwikz-mint ring-2 ring-kwikz-mint"
            : isCaptain
            ? "border-kwikz-mint"
            : "border-[var(--kwikz-white-92)] hover:-translate-y-0.5"
        }`}
      >
        {isCaptain && (
          <span className="absolute -bottom-2.5 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-kwikz-navy bg-kwikz-mint px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-kwikz-navy shadow">
            {t.draft.captainBadge}
          </span>
        )}
        <div className="flex w-full items-center justify-between gap-1 text-[10px] font-extrabold sm:text-xs">
          <span className="tabular-nums">{card.rating}</span>
          <span className="rounded bg-[var(--kwikz-navy-06)] px-1 text-[9px] font-bold">
            {card.primaryPosition}
          </span>
        </div>

        <div className="relative mt-1 h-10 w-10 overflow-hidden rounded-lg bg-[var(--kwikz-navy-06)] sm:h-12 sm:w-12">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.photoPath}
            alt={playerName}
            width={280}
            height={340}
            loading="lazy"
            className="h-full w-full object-cover object-top"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.crestPath}
            alt={card.clubName[locale]}
            width={160}
            height={160}
            loading="lazy"
            className="absolute bottom-0.5 end-0.5 h-4 w-4 rounded-full bg-kwikz-white p-0.5 object-contain shadow"
          />
        </div>

        <span className="mt-1 line-clamp-1 w-full text-[10px] font-bold leading-tight text-kwikz-navy sm:text-[11px]">
          {playerName}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`kwikz-interactive kwikz-card-deal relative flex w-full flex-col rounded-2xl border-2 bg-kwikz-white p-3 text-start text-kwikz-navy shadow-md ${
        selected
          ? "border-kwikz-mint bg-[var(--kwikz-mint-12)] ring-2 ring-kwikz-mint"
          : "border-[var(--kwikz-navy-12)] hover:-translate-y-0.5 hover:border-kwikz-navy"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-display text-2xl font-black leading-none tabular-nums text-kwikz-navy">
            {card.rating}
          </div>
          <div className="mt-1 inline-flex items-center gap-1 rounded bg-kwikz-navy px-1.5 py-0.5 text-[10px] font-bold text-kwikz-white">
            {card.primaryPosition}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.crestPath}
            alt={card.clubName[locale]}
            width={160}
            height={160}
            loading="lazy"
            className="h-7 w-7 rounded-md bg-kwikz-white object-contain"
          />
          {isSpecial && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-kwikz-mint px-2 py-0.5 text-[10px] font-extrabold text-kwikz-navy">
              <Award className="h-3 w-3" aria-hidden="true" />
              <span>{card.isLegend ? t.guess.legendBadge : "Star"}</span>
            </span>
          )}
        </div>
      </div>

      <div className="mt-2.5 aspect-[280/300] w-full overflow-hidden rounded-xl bg-[var(--kwikz-navy-06)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={card.photoPath}
          alt={playerName}
          width={280}
          height={340}
          loading="lazy"
          className="h-full w-full object-cover object-top"
        />
      </div>

      <div className="mt-2.5">
        <div className="line-clamp-1 text-sm font-extrabold text-kwikz-navy">
          {playerName}
        </div>
        <div className="line-clamp-1 text-[11px] font-medium text-[var(--kwikz-navy-65)]">
          {card.clubName[locale]} • {card.seasonLabel}
        </div>
        <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-[var(--kwikz-navy-65)]">
          <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {card.ratingMethod === "official_reference"
              ? t.draft.officialRef
              : t.draft.documentedEst}
          </span>
        </div>
      </div>

      {(selected || locked) && (
        <span className="absolute top-2.5 end-2.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-kwikz-mint text-kwikz-navy shadow">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      )}
    </button>
  );
}
