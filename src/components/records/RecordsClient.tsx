"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Award, Download, Eye, RotateCcw } from "lucide-react";
import { TacticalPitch } from "@/components/draft/TacticalPitch";
import { useKwikz } from "@/components/providers/KwikzContext";
import { FORMATIONS, PLAYER_CATALOG } from "@/lib/data/catalog";
import { exportDreamXIPng } from "@/lib/draft-export";
import { formatTeamRating } from "@/lib/game-engine/draft";
import type { PlayerCardItem } from "@/lib/game-engine/types";
import {
  loadGuestStore,
  type GuestSavedDraftXI,
  type GuestStoreState,
} from "@/lib/guest-storage";

interface CloudHistoryRow {
  id: string;
  mode: "guess" | "draft" | "quiz" | "duel";
  submode: string | null;
  league_filter: string | null;
  theme_filter: string | null;
  question_count: number | null;
  score_numeric: number;
  max_score: number;
  duration_seconds: number | null;
  metadata_json: Record<string, unknown>;
  completed_at: string;
}

export function RecordsClient() {
  const { locale, t, user } = useKwikz();
  const isOfficial = Boolean(user && user.emailVerified && user.status === "active");

  const [guestStore, setGuestStore] = useState<GuestStoreState | null>(null);
  const [cloudHistory, setCloudHistory] = useState<CloudHistoryRow[]>([]);
  const [cloudBestDraft, setCloudBestDraft] = useState<GuestSavedDraftXI | null>(null);
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [showBestPitch, setShowBestPitch] = useState(false);

  const cardsById = useMemo(
    () => new Map(PLAYER_CATALOG.map((c) => [c.cardId, c])),
    []
  );
  const formationsById = useMemo(
    () => new Map(FORMATIONS.map((f) => [f.id, f])),
    []
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) setGuestStore(loadGuestStore());
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isOfficial) return;
    fetch("/api/records", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { history?: CloudHistoryRow[]; bestDraft?: GuestSavedDraftXI | null } | null) => {
        if (data?.history) setCloudHistory(data.history);
        if (data?.bestDraft) setCloudBestDraft(data.bestDraft);
      })
      .catch(() => {});
  }, [isOfficial]);

  const activeBestDraft = isOfficial ? cloudBestDraft : guestStore?.bestDraft ?? null;

  const bestFormation = activeBestDraft
    ? formationsById.get(activeBestDraft.formationId) ?? null
    : null;

  const bestPicksMap: Record<number, PlayerCardItem> = useMemo(() => {
    const map: Record<number, PlayerCardItem> = {};
    if (!activeBestDraft) return map;
    for (const p of activeBestDraft.picks) {
      const card = cardsById.get(p.cardId);
      if (card) map[p.slotIndex] = card;
    }
    return map;
  }, [activeBestDraft, cardsById]);

  const handleDownloadBestDraft = async () => {
    if (!bestFormation || !activeBestDraft) return;
    const blob = await exportDreamXIPng({
      formation: bestFormation,
      picks: bestPicksMap,
      captainSlotIndex: activeBestDraft.captainSlotIndex,
      exactRating: activeBestDraft.exactRating,
      locale,
      captainBadgeText: t.draft.captainBadge,
      teamRatingLabel: t.draft.teamRatingLabel,
      creditsNote: `${t.draft.mediaCredits} • Wikimedia Commons`,
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kwikz-best-xi-${bestFormation.code}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  // Derive cloud best guess & quiz summaries
  const cloudBestGuess = useMemo(() => {
    const best: Record<string, number> = {};
    for (const row of cloudHistory) {
      if (row.mode === "guess" && row.submode) {
        best[row.submode] = Math.max(best[row.submode] ?? 0, row.score_numeric);
      }
    }
    return best;
  }, [cloudHistory]);

  const cloudBestQuiz = useMemo(() => {
    const best: Record<
      string,
      { score: number; total: number; label: string; dateIso: string }
    > = {};
    for (const row of cloudHistory) {
      if (row.mode === "quiz" && row.question_count) {
        const key = `${row.league_filter ?? "all"}:${row.theme_filter ?? "mixed"}:${row.question_count}`;
        const prev = best[key]?.score ?? -1;
        if (row.score_numeric > prev) {
          best[key] = {
            score: row.score_numeric,
            total: row.question_count,
            label: `${row.league_filter ?? "all"} • ${row.theme_filter ?? "mixed"} • ${row.question_count}Q`,
            dateIso: row.completed_at,
          };
        }
      }
    }
    return best;
  }, [cloudHistory]);

  const displayedHistory = useMemo(() => {
    if (isOfficial) {
      return cloudHistory
        .filter((h) => modeFilter === "all" || h.mode === modeFilter)
        .map((h) => ({
          id: h.id,
          mode: h.mode,
          scoreDisplay:
            h.mode === "draft"
              ? `${formatTeamRating(h.score_numeric, locale)} / 99`
              : `${h.score_numeric} / ${h.max_score}`,
          metaLabel: [h.submode, h.league_filter, h.theme_filter, h.question_count ? `${h.question_count}Q` : null]
            .filter(Boolean)
            .join(" • "),
          dateIso: h.completed_at,
        }));
    }
    return (guestStore?.history ?? [])
      .filter((h) => modeFilter === "all" || h.mode === modeFilter);
  }, [cloudHistory, guestStore?.history, isOfficial, locale, modeFilter]);

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] py-8 text-kwikz-white">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mb-6">
          <h1 className="font-display text-3xl font-extrabold text-kwikz-white sm:text-4xl">
            {t.records.title}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--kwikz-white-80)]">
            {isOfficial ? t.records.subtitleUser : t.records.subtitleGuest}
          </p>
        </div>

        {!isOfficial && (
          <div className="mb-6 rounded-2xl border border-[var(--kwikz-white-24)] bg-[var(--kwikz-white-07)] p-4 text-xs font-medium text-[var(--kwikz-white-92)]">
            {t.records.guestSyncNote}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Best Guess */}
          <section className="rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-lg">
            <h2 className="font-display text-xl font-extrabold">
              {t.records.bestGuessTitle}
            </h2>
            <div className="mt-4 space-y-3">
              {(["clues", "clubs", "photo"] as const).map((sub) => {
                const bestVal = isOfficial
                  ? cloudBestGuess[sub]
                  : guestStore?.bestGuess[sub];
                const hasActive = Boolean(guestStore?.activeGuess[sub]);
                return (
                  <div
                    key={sub}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] px-4 py-3"
                  >
                    <div>
                      <div className="text-sm font-bold">
                        {sub === "clues"
                          ? t.home.guess.cluesTitle
                          : sub === "clubs"
                          ? t.home.guess.clubsTitle
                          : t.home.guess.photoTitle}
                      </div>
                      {hasActive && (
                        <Link
                          href={`/play/guess/${sub}?resume=1`}
                          className="mt-1 inline-flex items-center gap-1 text-xs font-bold underline"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          {t.home.resumeButton}
                        </Link>
                      )}
                    </div>
                    <span className="font-display text-2xl font-black tabular-nums">
                      {bestVal !== undefined ? `${bestVal} / 15` : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Best Quiz */}
          <section className="rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-lg">
            <h2 className="font-display text-xl font-extrabold">
              {t.records.bestQuizTitle}
            </h2>
            <div className="mt-4 space-y-2.5">
              {isOfficial
                ? Object.entries(cloudBestQuiz).map(([key, item]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between rounded-xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] px-4 py-3"
                    >
                      <span className="text-xs font-bold">{item.label}</span>
                      <span className="font-display text-xl font-black tabular-nums">
                        {item.score} / {item.total}
                      </span>
                    </div>
                  ))
                : Object.entries(guestStore?.bestQuiz ?? {}).map(([key, item]) => (
                    <div
                      key={key}
                      className="flex items-center justify-between rounded-xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] px-4 py-3"
                    >
                      <span className="text-xs font-bold">
                        {item.leagueFilter} • {item.themeFilter} • {item.total}Q
                      </span>
                      <span className="font-display text-xl font-black tabular-nums">
                        {item.score} / {item.total}
                      </span>
                    </div>
                  ))}
              {((isOfficial && Object.keys(cloudBestQuiz).length === 0) ||
                (!isOfficial && Object.keys(guestStore?.bestQuiz ?? {}).length === 0)) && (
                <p className="text-sm text-[var(--kwikz-navy-65)]">
                  {t.records.noRecordYet}
                </p>
              )}
            </div>
          </section>
        </div>

        {/* Best Dream XI */}
        <section className="mt-6 rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-extrabold">
                {t.records.bestDraftTitle}
              </h2>
              {activeBestDraft && bestFormation ? (
                <p className="mt-1 text-sm font-bold text-[var(--kwikz-navy-80)]">
                  {bestFormation.name[locale]} •{" "}
                  {formatTeamRating(activeBestDraft.exactRating, locale)} / 99
                </p>
              ) : (
                <p className="mt-1 text-sm text-[var(--kwikz-navy-65)]">
                  {t.records.noRecordYet}
                </p>
              )}
            </div>

            {activeBestDraft && bestFormation && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setShowBestPitch((prev) => !prev)}
                  className="kwikz-interactive inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--kwikz-navy-20)] px-4 py-2 text-xs font-extrabold text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>{t.records.viewBestXI}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBestDraft}
                  className="kwikz-interactive inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-kwikz-mint px-4 py-2 text-xs font-extrabold text-kwikz-navy hover:bg-kwikz-mint-hover"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{t.draft.downloadPng}</span>
                </button>
              </div>
            )}
          </div>

          {showBestPitch && activeBestDraft && bestFormation && (
            <div className="mx-auto mt-6 max-w-xl">
              <TacticalPitch
                formation={bestFormation}
                picks={bestPicksMap}
                captainSlotIndex={activeBestDraft.captainSlotIndex}
                mode="readonly"
              />
            </div>
          )}
        </section>

        {/* Match History */}
        <section className="mt-6 rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-extrabold">
              {t.records.historyTitle}
            </h2>
            <select
              aria-label={t.records.filterMode}
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="rounded-xl border border-[var(--kwikz-navy-20)] bg-kwikz-white px-3 py-2 text-xs font-bold text-kwikz-navy"
            >
              <option value="all">{t.records.allModes}</option>
              <option value="guess">{t.home.guess.title}</option>
              <option value="draft">{t.home.draft.title}</option>
              <option value="quiz">{t.home.quiz.title}</option>
              {isOfficial && <option value="duel">{t.duel.title}</option>}
            </select>
          </div>

          {displayedHistory.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--kwikz-navy-65)]">
              {t.records.noRecordYet}
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-[var(--kwikz-navy-12)] text-xs font-extrabold uppercase text-[var(--kwikz-navy-65)]">
                  <tr>
                    <th className="py-2.5 text-start">{t.records.filterMode}</th>
                    <th className="py-2.5 text-start">Info</th>
                    <th className="py-2.5 text-start">{t.common.score}</th>
                    <th className="py-2.5 text-end">{t.leaderboards.date}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--kwikz-navy-12)]">
                  {displayedHistory.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 font-bold uppercase">{item.mode}</td>
                      <td className="py-3 text-xs font-medium text-[var(--kwikz-navy-80)]">
                        {item.metaLabel || "—"}
                      </td>
                      <td className="py-3 font-extrabold tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Award className="h-3.5 w-3.5" aria-hidden="true" />
                          {item.scoreDisplay}
                        </span>
                      </td>
                      <td className="py-3 text-end text-xs tabular-nums text-[var(--kwikz-navy-65)]">
                        {new Date(item.dateIso).toLocaleDateString(
                          locale === "ar" ? "ar-EG" : locale === "fr" ? "fr-FR" : "en-US"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
