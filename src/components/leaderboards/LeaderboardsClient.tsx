"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Eye, Info, Medal, Trophy, X } from "lucide-react";
import { TacticalPitch } from "@/components/draft/TacticalPitch";
import { AvatarBadge } from "@/components/profile/AvatarBadge";
import { useKwikz } from "@/components/providers/KwikzContext";
import { formatMessage } from "@/i18n";
import { FORMATIONS, PLAYER_CATALOG } from "@/lib/data/catalog";
import { LEAGUES } from "@/lib/data/leagues";
import { formatTeamRating } from "@/lib/game-engine/draft";
import type {
  LeagueFilter,
  PlayerCardItem,
  QuizLength,
  QuizThemeFilter,
} from "@/lib/game-engine/types";
import type { RankedLeaderboardEntry } from "@/app/api/leaderboards/route";

type CategoryKey =
  | "guess-clues"
  | "guess-clubs"
  | "guess-photo"
  | "draft"
  | "quiz"
  | "duel";

export function LeaderboardsClient() {
  const { locale, t } = useKwikz();
  const [category, setCategory] = useState<CategoryKey>("guess-clues");
  const [period, setPeriod] = useState<"all" | "7d">("all");
  const [leagueFilter, setLeagueFilter] = useState<LeagueFilter>("all");
  const [themeFilter, setThemeFilter] = useState<QuizThemeFilter>("mixed");
  const [quizLength, setQuizLength] = useState<QuizLength>(10);

  const [entries, setEntries] = useState<RankedLeaderboardEntry[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [personalEntry, setPersonalEntry] = useState<RankedLeaderboardEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewEntry, setPreviewEntry] = useState<RankedLeaderboardEntry | null>(null);

  const cardsById = useMemo(
    () => new Map(PLAYER_CATALOG.map((c) => [c.cardId, c])),
    []
  );
  const formationsById = useMemo(
    () => new Map(FORMATIONS.map((f) => [f.id, f])),
    []
  );

  const loadEntries = async (offset = 0, append = false) => {
    if (!append) setLoading(true);
    const params = new URLSearchParams({
      category,
      period,
      leagueFilter,
      themeFilter,
      length: String(quizLength),
      offset: String(offset),
      limit: "25",
    });
    try {
      const res = await fetch(`/api/leaderboards?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as {
        entries: RankedLeaderboardEntry[];
        totalPlayers: number;
        hasMore: boolean;
        personalEntry: RankedLeaderboardEntry | null;
      };
      setEntries((prev) => (append ? [...prev, ...data.entries] : data.entries));
      setTotalPlayers(data.totalPlayers);
      setHasMore(data.hasMore);
      setPersonalEntry(data.personalEntry);
    } catch {
      if (!append) setEntries([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadEntries(0, false);
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, period, leagueFilter, themeFilter, quizLength]);

  const categories: Array<{ key: CategoryKey; label: string }> = [
    { key: "guess-clues", label: `${t.home.guess.title} — ${t.home.guess.cluesTitle}` },
    { key: "guess-clubs", label: `${t.home.guess.title} — ${t.home.guess.clubsTitle}` },
    { key: "guess-photo", label: `${t.home.guess.title} — ${t.home.guess.photoTitle}` },
    { key: "draft", label: t.home.draft.title },
    { key: "quiz", label: t.home.quiz.title },
    { key: "duel", label: t.nav.duel },
  ];

  const formatScoreDisplay = (entry: RankedLeaderboardEntry) => {
    if (category === "draft") {
      return `${formatTeamRating(entry.scoreNumeric, locale)} / 99`;
    }
    if (category === "duel") {
      return formatMessage(t.leaderboards.duelWinsLabel, {
        wins: entry.wins ?? entry.scoreNumeric,
        matches: entry.matches ?? entry.maxScore,
      });
    }
    return `${Math.round(entry.scoreNumeric)} / ${Math.round(entry.maxScore)}`;
  };

  const previewFormation =
    previewEntry?.draftPreview
      ? formationsById.get(previewEntry.draftPreview.formationId) ?? null
      : null;

  const previewPicks: Record<number, PlayerCardItem> = useMemo(() => {
    const map: Record<number, PlayerCardItem> = {};
    if (!previewEntry?.draftPreview) return map;
    for (const p of previewEntry.draftPreview.picks) {
      const card = cardsById.get(p.cardId);
      if (card) map[p.slotIndex] = card;
    }
    return map;
  }, [cardsById, previewEntry]);

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-10 text-kwikz-white">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="rounded-2xl border border-[var(--kwikz-white-18)] bg-[var(--kwikz-white-07)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-kwikz-mint">
                <Trophy className="h-6 w-6" aria-hidden="true" />
                <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-kwikz-white">
                  {t.leaderboards.title}
                </h1>
              </div>
              <p className="mt-1 text-sm text-[var(--kwikz-white-78)]">
                {t.leaderboards.subtitle}
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[var(--kwikz-white-18)] bg-[var(--kwikz-navy-80)] p-1">
              {(["all", "7d"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  aria-pressed={period === p}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    period === p
                      ? "bg-kwikz-mint text-kwikz-navy"
                      : "text-kwikz-white hover:bg-[var(--kwikz-white-12)]"
                  }`}
                >
                  {p === "all" ? t.leaderboards.periodAllTime : t.leaderboards.periodWeek}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {categories.map((c) => {
              const active = category === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setCategory(c.key)}
                  aria-pressed={active}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                    active
                      ? "bg-kwikz-mint text-kwikz-navy shadow"
                      : "border border-[var(--kwikz-white-20)] bg-[var(--kwikz-white-07)] text-kwikz-white hover:bg-[var(--kwikz-white-14)]"
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          {category === "quiz" && (
            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--kwikz-white-14)] pt-4 sm:grid-cols-3">
              <label className="text-xs font-bold uppercase text-[var(--kwikz-white-75)]">
                {t.quiz.leagueLabel}
                <select
                  value={leagueFilter}
                  onChange={(e) => setLeagueFilter(e.target.value as LeagueFilter)}
                  className="mt-1 block w-full rounded-xl bg-kwikz-white px-3 py-2 text-xs font-bold text-kwikz-navy"
                >
                  <option value="all">{t.quiz.allFiveLeagues}</option>
                  {LEAGUES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name[locale]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-bold uppercase text-[var(--kwikz-white-75)]">
                {t.quiz.themeLabel}
                <select
                  value={themeFilter}
                  onChange={(e) => setThemeFilter(e.target.value as QuizThemeFilter)}
                  className="mt-1 block w-full rounded-xl bg-kwikz-white px-3 py-2 text-xs font-bold text-kwikz-navy"
                >
                  <option value="mixed">{t.quiz.themeMixed}</option>
                  <option value="recent">{t.quiz.themeRecent}</option>
                  <option value="history">{t.quiz.themeHistory}</option>
                </select>
              </label>

              <label className="text-xs font-bold uppercase text-[var(--kwikz-white-75)]">
                {t.quiz.lengthLabel}
                <select
                  value={quizLength}
                  onChange={(e) => setQuizLength(Number(e.target.value) as QuizLength)}
                  className="mt-1 block w-full rounded-xl bg-kwikz-white px-3 py-2 text-xs font-bold text-kwikz-navy"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                </select>
              </label>
            </div>
          )}
        </div>

        {personalEntry && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-kwikz-mint bg-kwikz-white px-5 py-4 text-kwikz-navy shadow-lg">
            <div className="flex items-center gap-3">
              <AvatarBadge avatarId={personalEntry.avatarId} size="sm" />
              <span className="font-display text-lg font-extrabold">
                {formatMessage(t.leaderboards.yourRank, { rank: personalEntry.rank })}
              </span>
              <span className="text-sm font-semibold">{personalEntry.username}</span>
            </div>
            <span className="font-display text-xl font-extrabold text-kwikz-navy">
              {formatScoreDisplay(personalEntry)}
            </span>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl bg-kwikz-white text-kwikz-navy shadow-2xl">
          {loading ? (
            <div className="p-8 text-center text-sm font-semibold">{t.common.loading}</div>
          ) : entries.length === 0 ? (
            <div className="p-10 text-center text-sm font-semibold text-[var(--kwikz-navy-70)]">
              {t.leaderboards.empty}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-04)] text-xs font-extrabold uppercase text-[var(--kwikz-navy-70)]">
                  <tr>
                    <th className="px-4 py-3 text-start">{t.leaderboards.rank}</th>
                    <th className="px-4 py-3 text-start">{t.leaderboards.player}</th>
                    <th className="px-4 py-3 text-start">{t.leaderboards.score}</th>
                    <th className="px-4 py-3 text-start">{t.leaderboards.date}</th>
                    {category === "draft" && <th className="px-4 py-3 text-end">XI</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--kwikz-navy-08)]">
                  {entries.map((entry) => (
                    <tr key={entry.userId} className="hover:bg-[var(--kwikz-navy-04)]">
                      <td className="px-4 py-3 font-display text-base font-extrabold">
                        <span className="inline-flex items-center gap-1.5">
                          {entry.rank <= 3 && (
                            <Medal className="h-4 w-4 text-kwikz-navy" aria-hidden="true" />
                          )}
                          #{entry.rank}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <AvatarBadge avatarId={entry.avatarId} size="sm" />
                          <span className="font-bold">{entry.username}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-display text-base font-extrabold">
                        {formatScoreDisplay(entry)}
                        {category === "draft" && entry.formationCode && (
                          <span className="ms-2 rounded bg-[var(--kwikz-navy-08)] px-1.5 py-0.5 text-[11px] font-bold">
                            {entry.formationCode}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--kwikz-navy-70)]">
                        {new Date(entry.completedAt).toISOString().slice(0, 10)}
                      </td>
                      {category === "draft" && (
                        <td className="px-4 py-3 text-end">
                          {entry.draftPreview ? (
                            <button
                              type="button"
                              onClick={() => setPreviewEntry(entry)}
                              className="inline-flex items-center gap-1 rounded-lg bg-kwikz-mint px-2.5 py-1 text-xs font-extrabold text-kwikz-navy hover:bg-[var(--kwikz-mint-hover)]"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              {t.leaderboards.viewXI}
                            </button>
                          ) : (
                            <span className="text-xs text-[var(--kwikz-navy-50)]">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {hasMore && (
            <div className="border-t border-[var(--kwikz-navy-12)] p-4 text-center">
              <button
                type="button"
                onClick={() => loadEntries(entries.length, true)}
                className="rounded-xl bg-kwikz-navy px-5 py-2 text-xs font-bold text-kwikz-white hover:opacity-90"
              >
                {t.leaderboards.loadMore} ({entries.length} / {totalPlayers})
              </button>
            </div>
          )}
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--kwikz-white-18)] bg-[var(--kwikz-white-07)] p-4 text-xs text-[var(--kwikz-white-85)]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-kwikz-mint" aria-hidden="true" />
          <p>{t.leaderboards.honestyNotice}</p>
        </div>
      </div>

      {previewEntry && previewFormation && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--kwikz-navy-90)] p-4"
        >
          <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-kwikz-white p-5 text-kwikz-navy shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-extrabold uppercase">
                  {previewEntry.username} — {previewFormation.code}
                </h2>
                <p className="text-xs font-bold text-[var(--kwikz-navy-70)]">
                  {t.draft.teamRatingLabel}:{" "}
                  {formatTeamRating(previewEntry.draftPreview?.exactRating ?? 0, locale)} / 99
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
                aria-label={t.common.close}
                className="rounded-lg border border-[var(--kwikz-navy-20)] p-2 hover:bg-[var(--kwikz-navy-06)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <TacticalPitch
              formation={previewFormation}
              picks={previewPicks}
              captainSlotIndex={previewEntry.draftPreview?.captainSlotIndex ?? null}
              mode="readonly"
            />
          </div>
        </div>
      )}
    </div>
  );
}
