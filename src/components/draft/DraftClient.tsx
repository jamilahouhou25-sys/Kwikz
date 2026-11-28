"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Crown,
  Download,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";
import { formatMessage } from "@/i18n";
import { FORMATIONS, PLAYER_CATALOG } from "@/lib/data/catalog";
import { exportDreamXIPng } from "@/lib/draft-export";
import {
  computeTeamRating,
  drawFiveFormations,
  formatTeamRating,
  generateSlotOffer,
  reconcileSlotOffer,
} from "@/lib/game-engine/draft";
import type { FormationDefinition, PlayerCardItem } from "@/lib/game-engine/types";
import {
  loadGuestStore,
  updateGuestStore,
  type GuestActiveDraft,
} from "@/lib/guest-storage";
import { DraftCard } from "./DraftCard";
import { TacticalPitch } from "./TacticalPitch";

function createFreshGuestDraft(): GuestActiveDraft {
  const drawn = drawFiveFormations(FORMATIONS);
  return {
    offeredFormationIds: drawn.map((f) => f.id),
    chosenFormationId: null,
    slots: {},
    captainSlotIndex: null,
    completed: false,
    updatedAt: new Date().toISOString(),
  };
}

export function DraftClient({
  resumeFlag,
  freshFlag,
}: {
  resumeFlag: boolean;
  freshFlag: boolean;
}) {
  const { locale, t, user } = useKwikz();
  const isOfficial = Boolean(user && user.emailVerified && user.status === "active");

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionVersion, setSessionVersion] = useState<number>(1);
  const [draft, setDraft] = useState<GuestActiveDraft | null>(null);
  const [activeSlotIndex, setActiveSlotIndex] = useState<number | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [pendingCaptainSlot, setPendingCaptainSlot] = useState<number | null>(null);
  const [recentlyLockedSlot, setRecentlyLockedSlot] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [shareOptIn, setShareOptIn] = useState<boolean>(
    user?.publicDraftOptIn ?? false
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const formationsById = useMemo(
    () => new Map(FORMATIONS.map((f) => [f.id, f])),
    []
  );
  const cardsById = useMemo(
    () => new Map(PLAYER_CATALOG.map((c) => [c.cardId, c])),
    []
  );

  const initGuest = useCallback((forceFresh: boolean) => {
    const store = loadGuestStore();
    if (!forceFresh && store.activeDraft && !store.activeDraft.completed) {
      setDraft(store.activeDraft);
    } else {
      const fresh = createFreshGuestDraft();
      updateGuestStore((prev) => ({ ...prev, activeDraft: fresh }));
      setDraft(fresh);
    }
    setActiveSlotIndex(null);
    setSelectedCandidateId(null);
    setPendingCaptainSlot(null);
    setLoading(false);
  }, []);

  const initOfficial = useCallback(
    async (forceFresh: boolean) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/games/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resume: !forceFresh && resumeFlag,
            forceFresh,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        if (!res.ok) throw new Error("Official draft API unavailable");
        const data = (await res.json()) as {
          sessionId: string;
          sessionVersion: number;
          draft: GuestActiveDraft;
        };
        setSessionId(data.sessionId);
        setSessionVersion(data.sessionVersion);
        setDraft(data.draft);
        setActiveSlotIndex(null);
        setSelectedCandidateId(null);
        setPendingCaptainSlot(null);
        setLoading(false);
      } catch {
        initGuest(forceFresh);
      }
    },
    [initGuest, resumeFlag]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (isOfficial) {
        void initOfficial(freshFlag);
      } else {
        initGuest(freshFlag);
      }
      if (
        typeof window !== "undefined" &&
        (window.location.search.includes("fresh=") ||
          window.location.search.includes("resume="))
      ) {
        window.history.replaceState(null, "", window.location.pathname);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [freshFlag, initGuest, initOfficial, isOfficial]);

  const chosenFormation: FormationDefinition | null = draft?.chosenFormationId
    ? formationsById.get(draft.chosenFormationId) ?? null
    : null;

  const picksBySlot: Record<number, PlayerCardItem> = useMemo(() => {
    const map: Record<number, PlayerCardItem> = {};
    if (!draft) return map;
    for (const [key, s] of Object.entries(draft.slots)) {
      if (s.chosenCardId) {
        const c = cardsById.get(s.chosenCardId);
        if (c) map[Number(key)] = c;
      }
    }
    return map;
  }, [cardsById, draft]);

  const lockedCount = Object.keys(picksBySlot).length;
  const all11Locked = lockedCount === 11;

  const teamRating = useMemo(() => {
    if (!all11Locked) return null;
    const ratings = Object.values(picksBySlot).map((c) => c.rating);
    return computeTeamRating(ratings);
  }, [all11Locked, picksBySlot]);

  // Select formation
  const handleSelectFormation = async (formationId: string) => {
    if (!draft || busy) return;
    setErrorMsg(null);

    if (isOfficial && sessionId) {
      setBusy(true);
      try {
        const res = await fetch("/api/games/draft", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "select_formation",
            sessionId,
            sessionVersion,
            formationId,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const data = (await res.json()) as {
          sessionVersion?: number;
          draft?: GuestActiveDraft;
          error?: string;
        };
        if (res.ok && data.draft) {
          setDraft(data.draft);
          if (data.sessionVersion) setSessionVersion(data.sessionVersion);
        } else {
          setErrorMsg(data.error ?? t.common.errorGeneric);
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    const next: GuestActiveDraft = {
      ...draft,
      chosenFormationId: formationId,
      updatedAt: new Date().toISOString(),
    };
    setDraft(next);
    updateGuestStore((prev) => ({ ...prev, activeDraft: next }));
  };

  // Open a slot & persist/reconcile its 5 card offers
  const handleOpenSlot = async (slotIndex: number) => {
    if (!draft || !chosenFormation || busy) return;
    if (picksBySlot[slotIndex]) return;
    setErrorMsg(null);
    setSelectedCandidateId(null);

    if (isOfficial && sessionId) {
      setBusy(true);
      try {
        const res = await fetch("/api/games/draft", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "open_slot",
            sessionId,
            sessionVersion,
            slotIndex,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const data = (await res.json()) as {
          sessionVersion?: number;
          draft?: GuestActiveDraft;
          error?: string;
        };
        if (res.ok && data.draft) {
          setDraft(data.draft);
          if (data.sessionVersion) setSessionVersion(data.sessionVersion);
          setActiveSlotIndex(slotIndex);
        } else {
          setErrorMsg(data.error ?? t.common.errorGeneric);
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    const slotDef = chosenFormation.slots.find((s) => s.slotIndex === slotIndex);
    if (!slotDef) return;
    const lockedPlayerIds = new Set(
      Object.values(picksBySlot).map((c) => c.playerId)
    );
    const existing = draft.slots[slotIndex];

    let updatedSlotState = existing;
    if (existing && existing.offeredCardIds.length === 5) {
      const reconciled = reconcileSlotOffer(
        existing.offeredCardIds,
        existing.specialRollTriggered,
        slotDef,
        PLAYER_CATALOG,
        lockedPlayerIds
      );
      updatedSlotState = { ...existing, offeredCardIds: reconciled };
    } else {
      const offer = generateSlotOffer(slotDef, PLAYER_CATALOG, lockedPlayerIds);
      updatedSlotState = {
        slotIndex,
        offeredCardIds: offer.cardIds,
        specialRollTriggered: offer.specialRollTriggered,
        chosenCardId: null,
      };
    }

    const next: GuestActiveDraft = {
      ...draft,
      slots: { ...draft.slots, [slotIndex]: updatedSlotState },
      updatedAt: new Date().toISOString(),
    };
    setDraft(next);
    updateGuestStore((prev) => ({ ...prev, activeDraft: next }));
    setActiveSlotIndex(slotIndex);
  };

  // Lock chosen card permanently in slot
  const handleConfirmCard = async () => {
    if (!draft || activeSlotIndex === null || !selectedCandidateId || busy) return;
    setErrorMsg(null);

    if (isOfficial && sessionId) {
      setBusy(true);
      try {
        const res = await fetch("/api/games/draft", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "lock_slot",
            sessionId,
            sessionVersion,
            slotIndex: activeSlotIndex,
            cardId: selectedCandidateId,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const data = (await res.json()) as {
          sessionVersion?: number;
          draft?: GuestActiveDraft;
          error?: string;
        };
        if (res.ok && data.draft) {
          setRecentlyLockedSlot(activeSlotIndex);
          setDraft(data.draft);
          if (data.sessionVersion) setSessionVersion(data.sessionVersion);
          setActiveSlotIndex(null);
          setSelectedCandidateId(null);
        } else {
          setErrorMsg(data.error ?? t.common.errorGeneric);
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    const slotState = draft.slots[activeSlotIndex];
    if (!slotState) return;
    const next: GuestActiveDraft = {
      ...draft,
      slots: {
        ...draft.slots,
        [activeSlotIndex]: { ...slotState, chosenCardId: selectedCandidateId },
      },
      updatedAt: new Date().toISOString(),
    };
    setRecentlyLockedSlot(activeSlotIndex);
    setDraft(next);
    updateGuestStore((prev) => ({ ...prev, activeDraft: next }));
    setActiveSlotIndex(null);
    setSelectedCandidateId(null);
  };

  // Confirm Captain & complete draft
  const handleConfirmCaptain = async () => {
    if (!draft || !chosenFormation || !all11Locked || pendingCaptainSlot === null || busy) {
      return;
    }
    setErrorMsg(null);

    if (isOfficial && sessionId) {
      setBusy(true);
      try {
        const res = await fetch("/api/games/draft", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "set_captain",
            sessionId,
            sessionVersion,
            slotIndex: pendingCaptainSlot,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const data = (await res.json()) as {
          sessionVersion?: number;
          draft?: GuestActiveDraft;
          error?: string;
        };
        if (res.ok && data.draft) {
          setDraft(data.draft);
          if (data.sessionVersion) setSessionVersion(data.sessionVersion);
        } else {
          setErrorMsg(data.error ?? t.common.errorGeneric);
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    const next: GuestActiveDraft = {
      ...draft,
      captainSlotIndex: pendingCaptainSlot,
      completed: true,
      updatedAt: new Date().toISOString(),
    };
    setDraft(next);

    const exact = teamRating?.exactAverage ?? 0;
    const picksArray = Object.entries(picksBySlot).map(([slotIdx, card]) => ({
      slotIndex: Number(slotIdx),
      cardId: card.cardId,
    }));

    updateGuestStore((prev) => {
      const isNewBest =
        !prev.bestDraft || exact > prev.bestDraft.exactRating;
      return {
        ...prev,
        activeDraft: null,
        bestDraft: isNewBest
          ? {
              formationId: chosenFormation.id,
              formationCode: chosenFormation.code,
              exactRating: exact,
              captainSlotIndex: pendingCaptainSlot,
              picks: picksArray,
              dateIso: new Date().toISOString(),
            }
          : prev.bestDraft,
        history: [
          {
            id: crypto.randomUUID(),
            mode: "draft" as const,
            scoreDisplay: `${formatTeamRating(exact, locale)} / 99`,
            numericScore: exact,
            maxScore: 99,
            metaLabel: chosenFormation.code,
            dateIso: new Date().toISOString(),
          },
          ...prev.history,
        ].slice(0, 40),
      };
    });
  };

  const handleToggleShareOptIn = async (checked: boolean) => {
    setShareOptIn(checked);
    if (!isOfficial) return;
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicDraftOptIn: checked }),
    }).catch(() => {});
  };

  const handleExportPng = async () => {
    if (!chosenFormation || !draft?.captainSlotIndex || !teamRating || exporting) return;
    setExporting(true);
    try {
      const blob = await exportDreamXIPng({
        formation: chosenFormation,
        picks: picksBySlot,
        captainSlotIndex: draft.captainSlotIndex,
        exactRating: teamRating.exactAverage,
        locale,
        captainBadgeText: t.draft.captainBadge,
        teamRatingLabel: t.draft.teamRatingLabel,
        creditsNote: `${t.draft.mediaCredits} • Wikimedia Commons`,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kwikz-xi-${chosenFormation.code}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setErrorMsg(t.common.errorGeneric);
    } finally {
      setExporting(false);
    }
  };

  const handleRestart = () => {
    if (isOfficial) initOfficial(true);
    else initGuest(true);
  };

  if (loading || !draft) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-center text-kwikz-navy">
        <p className="text-base font-semibold">{t.common.loading}</p>
      </div>
    );
  }

  const activeSlotState =
    activeSlotIndex !== null ? draft.slots[activeSlotIndex] : undefined;
  const activeSlotDef =
    activeSlotIndex !== null
      ? chosenFormation?.slots.find((s) => s.slotIndex === activeSlotIndex)
      : undefined;
  const offeredCards: PlayerCardItem[] = activeSlotState
    ? activeSlotState.offeredCardIds
        .map((id) => cardsById.get(id))
        .filter((c): c is PlayerCardItem => Boolean(c))
    : [];

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] py-8 text-kwikz-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/#modes"
            className="kwikz-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--kwikz-white-24)] bg-[var(--kwikz-white-07)] px-3 py-1.5 text-xs font-bold text-kwikz-white hover:bg-[var(--kwikz-white-14)]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t.common.backHome}</span>
          </Link>

          <div className="flex items-center gap-3">
            {chosenFormation && (
              <span
                data-testid="draft-progress-badge"
                className="rounded-xl bg-kwikz-white px-3.5 py-1.5 text-xs font-extrabold tabular-nums text-kwikz-navy"
              >
                {chosenFormation.code} •{" "}
                {formatMessage(t.draft.progressOf11, { count: lockedCount })}
              </span>
            )}
            <button
              type="button"
              onClick={handleRestart}
              className="kwikz-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--kwikz-white-24)] px-3 py-1.5 text-xs font-bold text-kwikz-white hover:bg-[var(--kwikz-white-14)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.home.startNewButton}</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-kwikz-mint bg-kwikz-white px-4 py-3 text-xs font-bold text-kwikz-navy"
          >
            {errorMsg}
          </div>
        )}

        {/* PHASE 1: CHOOSE FORMATION */}
        {!chosenFormation && (
          <div className="rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-xl sm:p-8">
            <h1 className="font-display text-3xl font-extrabold text-kwikz-navy">
              {t.draft.chooseFormationTitle}
            </h1>
            <p className="mt-1 text-sm font-medium text-[var(--kwikz-navy-65)]">
              {t.draft.chooseFormationSubtitle}
            </p>
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {draft.offeredFormationIds.map((fid) => {
                const form = formationsById.get(fid);
                if (!form) return null;
                return (
                  <button
                    key={form.id}
                    type="button"
                    disabled={busy}
                    onClick={() => handleSelectFormation(form.id)}
                    data-testid={`formation-option-${form.id}`}
                    className="kwikz-interactive kwikz-card-deal flex flex-col items-center justify-between rounded-2xl border-2 border-[var(--kwikz-navy-20)] bg-[var(--kwikz-navy-06)] p-4 text-center hover:border-kwikz-mint hover:bg-[var(--kwikz-mint-12)]"
                  >
                    <div className="font-display text-3xl font-black text-kwikz-navy">
                      {form.code}
                    </div>
                    <div className="mt-1 text-xs font-bold text-[var(--kwikz-navy-80)]">
                      {form.name[locale]}
                    </div>
                    <span className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-kwikz-mint px-3 py-2 text-xs font-extrabold text-kwikz-navy">
                      {t.draft.selectFormation}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* PHASE 2 / 3 / 4: PITCH + PICKING / CAPTAIN / FINAL */}
        {chosenFormation && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Pitch column */}
            <div className="lg:col-span-7">
              <TacticalPitch
                formation={chosenFormation}
                picks={picksBySlot}
                activeSlotIndex={activeSlotIndex}
                captainSlotIndex={
                  draft.completed
                    ? draft.captainSlotIndex
                    : pendingCaptainSlot
                }
                recentlyLockedSlot={recentlyLockedSlot}
                mode={
                  draft.completed
                    ? "readonly"
                    : all11Locked
                    ? "captain"
                    : "picking"
                }
                onSlotClick={(slotIdx) => {
                  if (all11Locked && !draft.completed) {
                    setPendingCaptainSlot(slotIdx);
                  } else if (!all11Locked) {
                    handleOpenSlot(slotIdx);
                  }
                }}
              />
            </div>

            {/* Right panel (or stacked below pitch on mobile/tablet) */}
            <div className="lg:col-span-5">
              {draft.completed && teamRating ? (
                <div
                  data-testid="draft-final-panel"
                  className="kwikz-animate-in rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-xl"
                >
                  <h1 className="font-display text-3xl font-extrabold text-kwikz-navy">
                    {t.draft.finalTitle}
                  </h1>
                  <div className="mt-4 flex items-center justify-between rounded-2xl bg-kwikz-navy p-5 text-kwikz-white">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-[var(--kwikz-white-80)]">
                        {t.draft.teamRatingLabel}
                      </div>
                      <div
                        data-testid="draft-final-rating"
                        className="mt-1 font-display text-4xl font-black tabular-nums text-kwikz-mint"
                      >
                        {formatMessage(t.draft.ratingOutOf99, {
                          rating: formatTeamRating(teamRating.exactAverage, locale),
                        })}
                      </div>
                    </div>
                    <span className="rounded-xl bg-kwikz-white px-3 py-1.5 text-sm font-black text-kwikz-navy">
                      {chosenFormation.code}
                    </span>
                  </div>

                  {isOfficial && (
                    <label className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] p-3 text-xs font-semibold text-kwikz-navy">
                      <input
                        type="checkbox"
                        checked={shareOptIn}
                        onChange={(e) => handleToggleShareOptIn(e.target.checked)}
                        className="h-4 w-4 accent-[#0B1640]"
                      />
                      <span>{t.draft.shareLeaderboardLabel}</span>
                    </label>
                  )}

                  <div className="mt-5 flex flex-col gap-3">
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={handleExportPng}
                      data-testid="draft-export-png-btn"
                      className="kwikz-interactive inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-kwikz-mint px-5 py-3 text-sm font-extrabold text-kwikz-navy hover:bg-kwikz-mint-hover"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {exporting ? t.draft.downloadingPng : t.draft.downloadPng}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRestart}
                      className="kwikz-interactive inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--kwikz-navy-20)] px-5 py-2.5 text-sm font-bold text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>{t.common.playAgain}</span>
                    </button>
                  </div>

                  <p className="mt-4 text-[11px] font-medium text-[var(--kwikz-navy-65)]">
                    {t.draft.mediaCredits} •{" "}
                    {isOfficial ? t.common.savedCloud : t.common.guestRecordNotice}
                  </p>
                </div>
              ) : all11Locked ? (
                <div
                  data-testid="draft-captain-panel"
                  className="kwikz-animate-in rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-xl"
                >
                  <div className="inline-flex items-center gap-2 rounded-lg bg-[var(--kwikz-mint-20)] px-3 py-1 text-xs font-extrabold text-kwikz-navy">
                    <Crown className="h-4 w-4" aria-hidden="true" />
                    <span>11 / 11</span>
                  </div>
                  <h2 className="mt-3 font-display text-2xl font-extrabold text-kwikz-navy">
                    {t.draft.chooseCaptainTitle}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--kwikz-navy-80)]">
                    {t.draft.chooseCaptainSubtitle}
                  </p>

                  {pendingCaptainSlot !== null && picksBySlot[pendingCaptainSlot] && (
                    <div className="mt-4 rounded-xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] p-3 text-sm font-bold text-kwikz-navy">
                      {t.draft.captainBadge}:{" "}
                      {picksBySlot[pendingCaptainSlot]!.name[locale]} (
                      {picksBySlot[pendingCaptainSlot]!.rating})
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={pendingCaptainSlot === null || busy}
                    onClick={handleConfirmCaptain}
                    data-testid="draft-confirm-captain-btn"
                    className="kwikz-interactive mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-kwikz-mint px-5 py-3 text-sm font-extrabold text-kwikz-navy disabled:opacity-45 hover:bg-kwikz-mint-hover"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{t.draft.confirmCaptain}</span>
                  </button>
                </div>
              ) : activeSlotDef && activeSlotState ? (
                <div
                  data-testid="draft-offer-panel"
                  className="rounded-2xl bg-kwikz-white p-5 text-kwikz-navy shadow-xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-xl font-extrabold text-kwikz-navy">
                      {formatMessage(t.draft.slotOptionsTitle, {
                        slot: `${activeSlotDef.label[locale]} (${activeSlotDef.slotCode})`,
                      })}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                        activeSlotState.specialRollTriggered
                          ? "bg-kwikz-mint text-kwikz-navy"
                          : "bg-[var(--kwikz-navy-06)] text-kwikz-navy"
                      }`}
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {activeSlotState.specialRollTriggered
                          ? t.draft.specialRollBadge
                          : t.draft.standardRollBadge}
                      </span>
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
                    {offeredCards.map((card) => (
                      <DraftCard
                        key={card.cardId}
                        card={card}
                        selected={selectedCandidateId === card.cardId}
                        onClick={() => setSelectedCandidateId(card.cardId)}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={!selectedCandidateId || busy}
                    onClick={handleConfirmCard}
                    data-testid="draft-confirm-player-btn"
                    className="kwikz-interactive mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-kwikz-mint px-5 py-3 text-sm font-extrabold text-kwikz-navy disabled:opacity-45 hover:bg-kwikz-mint-hover"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>{t.draft.confirmPlayer}</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-xl">
                  <h2 className="font-display text-2xl font-extrabold text-kwikz-navy">
                    {chosenFormation.name[locale]}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--kwikz-navy-80)]">
                    {t.draft.pickSlotHint}
                  </p>
                  <div className="mt-4 rounded-xl bg-[var(--kwikz-navy-06)] p-3 text-xs font-semibold text-kwikz-navy">
                    {isOfficial ? t.common.savedCloud : t.common.guestRecordNotice}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
