"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  HelpCircle,
  Layers,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";
import { formatMessage } from "@/i18n";
import { PLAYER_CATALOG } from "@/lib/data/catalog";
import {
  evaluateFreeTextGuess,
  generateClubOptions,
  getPhotoStageForAttempts,
  getRevealedLetters,
  GUESS_MAX_ATTEMPTS,
  GUESS_ROUNDS_COUNT,
  pointsForAttempt,
  selectGuessPlayers,
} from "@/lib/game-engine/guess";
import { isGuessInputEmpty } from "@/lib/game-engine/normalize";
import type { GuessSubmode, PlayerCardItem } from "@/lib/game-engine/types";
import {
  loadGuestStore,
  updateGuestStore,
  type GuestActiveGuess,
  type GuestGuessRoundState,
} from "@/lib/guest-storage";

interface OfficialGuessView {
  sessionId: string;
  sessionVersion: number;
  submode: GuessSubmode;
  currentIndex: number;
  totalScore: number;
  completed: boolean;
  rounds: Array<{
    roundIndex: number;
    attemptsUsed: number;
    pointsEarned: number;
    status: "active" | "correct" | "incorrect";
    cluesVisible: string[];
    clubHistory: Array<{ clubName: string; periodLabel: string }>;
    clubOptions: Array<{ playerId: string; name: string }>;
    triedPlayerIds: string[];
    triedTexts: string[];
    photoUrl: string | null;
    revealedLetters: string[];
    revealedPlayer: {
      name: string;
      nationality: string;
      isLegend: boolean;
      photoPath: string;
      clubName: string;
    } | null;
  }>;
}

function buildNewGuestGuess(submode: GuessSubmode): GuestActiveGuess {
  const picked = selectGuessPlayers(PLAYER_CATALOG, submode);
  const rounds: GuestGuessRoundState[] = picked.map((p) => ({
    playerId: p.playerId,
    attemptsUsed: 0,
    pointsEarned: 0,
    status: "active",
    triedPlayerIds: [],
    triedTexts: [],
    optionPlayerIds:
      submode === "clubs" ? generateClubOptions(p, PLAYER_CATALOG) : undefined,
  }));

  return {
    submode,
    rounds,
    currentIndex: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function GuessClient({
  submode,
  resumeFlag,
  freshFlag,
}: {
  submode: GuessSubmode;
  resumeFlag: boolean;
  freshFlag: boolean;
}) {
  const { locale, t, user } = useKwikz();
  const isOfficial = Boolean(user && user.emailVerified && user.status === "active");

  const [guestGame, setGuestGame] = useState<GuestActiveGuess | null>(null);
  const [officialGame, setOfficialGame] = useState<OfficialGuessView | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  const playerMap = useMemo(
    () => new Map(PLAYER_CATALOG.map((p) => [p.playerId, p])),
    []
  );

  const initGuest = useCallback(
    (forceFresh: boolean) => {
      const store = loadGuestStore();
      const existing = store.activeGuess[submode];
      if (!forceFresh && existing && existing.rounds.length === GUESS_ROUNDS_COUNT) {
        const allDone = existing.rounds.every((r) => r.status !== "active");
        setGuestGame(existing);
        setFinished(allDone && existing.currentIndex >= GUESS_ROUNDS_COUNT - 1);
      } else {
        const created = buildNewGuestGuess(submode);
        updateGuestStore((prev) => ({
          ...prev,
          activeGuess: { ...prev.activeGuess, [submode]: created },
        }));
        setGuestGame(created);
        setFinished(false);
      }
      setLoading(false);
    },
    [submode]
  );

  const initOfficial = useCallback(
    async (forceFresh: boolean) => {
      setLoading(true);
      setFeedbackError(null);
      try {
        const res = await fetch("/api/games/guess", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            submode,
            resume: !forceFresh && resumeFlag,
            forceFresh,
            locale,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        if (!res.ok) {
          throw new Error("Official guess API unavailable");
        }
        const data = (await res.json()) as { game: OfficialGuessView };
        setOfficialGame(data.game);
        setFinished(data.game.completed);
        setLoading(false);
      } catch {
        // Fallback smoothly to guest mode if server not connected yet
        initGuest(forceFresh);
      }
    },
    [initGuest, locale, resumeFlag, submode]
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setInputValue("");
      setFeedbackError(null);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freshFlag, isOfficial, resumeFlag, submode]);

  useEffect(() => {
    if (!isOfficial || !officialGame) return;
    fetch(`/api/games/guess?sessionId=${officialGame.sessionId}&locale=${locale}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { game?: OfficialGuessView } | null) => {
        if (data?.game) {
          setOfficialGame(data.game);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const handleRestart = () => {
    setInputValue("");
    setFeedbackError(null);
    setFinished(false);
    if (isOfficial) {
      initOfficial(true);
    } else {
      initGuest(true);
    }
  };

  // --- Guest submission ---
  const handleGuestTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestGame) return;
    if (isGuessInputEmpty(inputValue)) {
      setFeedbackError(t.guess.emptyWarning);
      return;
    }
    setFeedbackError(null);
    const round = guestGame.rounds[guestGame.currentIndex];
    if (!round || round.status !== "active") return;
    const player = playerMap.get(round.playerId);
    if (!player) return;

    const evalRes = evaluateFreeTextGuess(
      inputValue,
      player.aliases,
      round.attemptsUsed
    );

    const updatedRound: GuestGuessRoundState = {
      ...round,
      attemptsUsed: evalRes.attemptsUsedAfter,
      pointsEarned: evalRes.pointsEarned,
      status: evalRes.isCorrect
        ? "correct"
        : evalRes.isRoundFinished
        ? "incorrect"
        : "active",
      triedTexts: [...round.triedTexts, inputValue.trim()],
    };

    const nextRounds = guestGame.rounds.map((r, idx) =>
      idx === guestGame.currentIndex ? updatedRound : r
    );
    const nextState: GuestActiveGuess = {
      ...guestGame,
      rounds: nextRounds,
      updatedAt: new Date().toISOString(),
    };

    setGuestGame(nextState);
    setInputValue("");

    const totalScore = nextRounds.reduce((acc, r) => acc + r.pointsEarned, 0);
    const allResolved = nextRounds.every((r) => r.status !== "active");

    updateGuestStore((prev) => ({
      ...prev,
      bestGuess: allResolved
        ? {
            ...prev.bestGuess,
            [submode]: Math.max(prev.bestGuess[submode] ?? 0, totalScore),
          }
        : prev.bestGuess,
      activeGuess: { ...prev.activeGuess, [submode]: nextState },
    }));
  };

  const handleGuestClubChoice = (chosenPlayerId: string) => {
    if (!guestGame) return;
    const round = guestGame.rounds[guestGame.currentIndex];
    if (!round || round.status !== "active") return;
    if (round.triedPlayerIds.includes(chosenPlayerId)) {
      setFeedbackError(t.guess.alreadyTried);
      return;
    }
    setFeedbackError(null);

    const isCorrect = chosenPlayerId === round.playerId;
    const attemptsAfter = round.attemptsUsed + 1;
    const roundDone = isCorrect || attemptsAfter >= GUESS_MAX_ATTEMPTS;
    const points = isCorrect
      ? pointsForAttempt(attemptsAfter as 1 | 2 | 3)
      : 0;

    const updatedRound: GuestGuessRoundState = {
      ...round,
      attemptsUsed: attemptsAfter,
      pointsEarned: points,
      status: isCorrect ? "correct" : roundDone ? "incorrect" : "active",
      triedPlayerIds: [...round.triedPlayerIds, chosenPlayerId],
    };

    const nextRounds = guestGame.rounds.map((r, idx) =>
      idx === guestGame.currentIndex ? updatedRound : r
    );
    const nextState: GuestActiveGuess = {
      ...guestGame,
      rounds: nextRounds,
      updatedAt: new Date().toISOString(),
    };
    setGuestGame(nextState);

    const totalScore = nextRounds.reduce((acc, r) => acc + r.pointsEarned, 0);
    const allResolved = nextRounds.every((r) => r.status !== "active");

    updateGuestStore((prev) => ({
      ...prev,
      bestGuess: allResolved
        ? {
            ...prev.bestGuess,
            [submode]: Math.max(prev.bestGuess[submode] ?? 0, totalScore),
          }
        : prev.bestGuess,
      activeGuess: { ...prev.activeGuess, [submode]: nextState },
    }));
  };

  const handleGuestNext = () => {
    if (!guestGame) return;
    setInputValue("");
    setFeedbackError(null);
    if (guestGame.currentIndex + 1 >= GUESS_ROUNDS_COUNT) {
      const totalScore = guestGame.rounds.reduce((acc, r) => acc + r.pointsEarned, 0);
      updateGuestStore((prev) => {
        const nextActive = { ...prev.activeGuess };
        delete nextActive[submode];
        return {
          ...prev,
          bestGuess: {
            ...prev.bestGuess,
            [submode]: Math.max(prev.bestGuess[submode] ?? 0, totalScore),
          },
          activeGuess: nextActive,
          history: [
            {
              id: crypto.randomUUID(),
              mode: "guess" as const,
              submode,
              scoreDisplay: `${totalScore} / 15`,
              numericScore: totalScore,
              maxScore: 15,
              metaLabel: submode,
              dateIso: new Date().toISOString(),
            },
            ...prev.history,
          ].slice(0, 40),
        };
      });
      setFinished(true);
      return;
    }

    const nextState: GuestActiveGuess = {
      ...guestGame,
      currentIndex: guestGame.currentIndex + 1,
      updatedAt: new Date().toISOString(),
    };
    setGuestGame(nextState);
    updateGuestStore((prev) => ({
      ...prev,
      activeGuess: { ...prev.activeGuess, [submode]: nextState },
    }));
  };

  // --- Official submission ---
  const handleOfficialSubmit = async (payload: {
    guessText?: string;
    selectedPlayerId?: string;
  }) => {
    if (!officialGame || submitting) return;
    if (
      payload.guessText !== undefined &&
      isGuessInputEmpty(payload.guessText)
    ) {
      setFeedbackError(t.guess.emptyWarning);
      return;
    }
    setFeedbackError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/games/guess", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          sessionId: officialGame.sessionId,
          sessionVersion: officialGame.sessionVersion,
          locale,
          idempotencyKey: crypto.randomUUID(),
          ...payload,
        }),
      });
      const data = (await res.json()) as { game?: OfficialGuessView; error?: string };
      if (!res.ok || !data.game) {
        setFeedbackError(data.error ?? t.common.errorGeneric);
      } else {
        setOfficialGame(data.game);
        setInputValue("");
      }
    } catch {
      setFeedbackError(t.common.offlineWarning);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOfficialNext = async () => {
    if (!officialGame || submitting) return;
    setSubmitting(true);
    setFeedbackError(null);
    try {
      const res = await fetch("/api/games/guess", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "next",
          sessionId: officialGame.sessionId,
          sessionVersion: officialGame.sessionVersion,
          locale,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = (await res.json()) as { game?: OfficialGuessView; error?: string };
      if (res.ok && data.game) {
        setOfficialGame(data.game);
        setFinished(data.game.completed);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center text-kwikz-navy">
        <p className="text-base font-semibold">{t.common.loading}</p>
      </div>
    );
  }

  // Derive unified view state from Official or Guest
  const activeIndex = officialGame
    ? officialGame.currentIndex
    : guestGame?.currentIndex ?? 0;

  const totalScore = officialGame
    ? officialGame.totalScore
    : guestGame?.rounds.reduce((s, r) => s + r.pointsEarned, 0) ?? 0;

  const currentGuestRound = guestGame?.rounds[activeIndex];
  const currentGuestPlayer: PlayerCardItem | undefined = currentGuestRound
    ? playerMap.get(currentGuestRound.playerId)
    : undefined;

  const currentOfficialRound = officialGame?.rounds[activeIndex];

  const roundStatus = officialGame
    ? currentOfficialRound?.status ?? "active"
    : currentGuestRound?.status ?? "active";
  const attemptsUsed = officialGame
    ? currentOfficialRound?.attemptsUsed ?? 0
    : currentGuestRound?.attemptsUsed ?? 0;
  const attemptsLeft = Math.max(0, GUESS_MAX_ATTEMPTS - attemptsUsed);
  const pointsEarned = officialGame
    ? currentOfficialRound?.pointsEarned ?? 0
    : currentGuestRound?.pointsEarned ?? 0;

  const submodeTabs: Array<{ key: GuessSubmode; label: string; icon: React.ReactNode }> = [
    {
      key: "clues",
      label: t.home.guess.cluesTitle,
      icon: <HelpCircle className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "clubs",
      label: t.home.guess.clubsTitle,
      icon: <Layers className="h-4 w-4" aria-hidden="true" />,
    },
    {
      key: "photo",
      label: t.home.guess.photoTitle,
      icon: <Camera className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] py-8 text-kwikz-white">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        {/* Top bar */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/#modes"
            className="kwikz-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--kwikz-white-24)] bg-[var(--kwikz-white-07)] px-3 py-1.5 text-xs font-bold text-kwikz-white hover:bg-[var(--kwikz-white-14)]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t.common.backHome}</span>
          </Link>

          <div className="flex flex-wrap gap-1.5">
            {submodeTabs.map((tab) => (
              <Link
                key={tab.key}
                href={`/play/guess/${tab.key}`}
                className={`kwikz-interactive inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                  submode === tab.key
                    ? "bg-kwikz-mint text-kwikz-navy"
                    : "border border-[var(--kwikz-white-24)] text-kwikz-white hover:bg-[var(--kwikz-white-14)]"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </Link>
            ))}
          </div>
        </div>

        {/* Main reading card */}
        <div className="rounded-2xl bg-kwikz-white p-5 text-kwikz-navy shadow-xl sm:p-8">
          {!isOfficial && (
            <div className="mb-4 rounded-xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] px-3.5 py-2 text-xs font-medium text-kwikz-navy">
              {t.common.guestRecordNotice}
            </div>
          )}

          {finished ? (
            <div className="kwikz-animate-in">
              <h1 className="font-display text-3xl font-extrabold text-kwikz-navy">
                {t.guess.finalTitle}
              </h1>
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-kwikz-navy p-5 text-kwikz-white">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--kwikz-white-80)]">
                    {t.common.score}
                  </div>
                  <div
                    data-testid="guess-final-score"
                    className="mt-1 font-display text-4xl font-black tabular-nums text-kwikz-mint"
                  >
                    {totalScore} / 15
                  </div>
                </div>
                <span className="rounded-xl bg-kwikz-white px-3 py-1.5 text-xs font-bold text-kwikz-navy">
                  {isOfficial ? t.common.savedCloud : t.common.savedLocal}
                </span>
              </div>

              <div className="mt-6 overflow-hidden rounded-xl border border-[var(--kwikz-navy-12)]">
                <table className="w-full text-start text-sm">
                  <thead className="bg-[var(--kwikz-navy-06)] text-xs font-bold uppercase text-kwikz-navy">
                    <tr>
                      <th className="px-4 py-3 text-start">#</th>
                      <th className="px-4 py-3 text-start">{t.guess.summaryPlayer}</th>
                      <th className="px-4 py-3 text-end">{t.guess.summaryPoints}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--kwikz-navy-12)]">
                    {(officialGame?.rounds ?? guestGame?.rounds ?? []).map((r, i) => {
                      const pName = officialGame
                        ? (r as OfficialGuessView["rounds"][number]).revealedPlayer?.name ?? "—"
                        : playerMap.get((r as GuestGuessRoundState).playerId)?.name[locale] ?? "—";
                      return (
                        <tr key={i}>
                          <td className="px-4 py-3 font-bold tabular-nums">{i + 1}</td>
                          <td className="px-4 py-3 font-semibold">{pName}</td>
                          <td className="px-4 py-3 text-end font-extrabold tabular-nums">
                            {r.pointsEarned} / 3
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleRestart}
                  className="kwikz-interactive inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-kwikz-mint px-5 py-2.5 text-sm font-extrabold text-kwikz-navy hover:bg-kwikz-mint-hover"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>{t.common.playAgain}</span>
                </button>
                <Link
                  href="/records"
                  className="kwikz-interactive inline-flex min-h-[44px] items-center rounded-xl border border-[var(--kwikz-navy-20)] px-5 py-2.5 text-sm font-bold text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
                >
                  {t.nav.records}
                </Link>
              </div>
            </div>
          ) : (
            <div>
              {/* Round & Score Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kwikz-navy-12)] pb-4">
                <div className="flex items-center gap-2">
                  <span
                    data-testid="guess-round-badge"
                    className="rounded-lg bg-kwikz-navy px-3 py-1 text-xs font-extrabold text-kwikz-white tabular-nums"
                  >
                    {formatMessage(t.guess.roundOf, {
                      current: activeIndex + 1,
                      total: GUESS_ROUNDS_COUNT,
                    })}
                  </span>
                  <span
                    data-testid="guess-attempts-badge"
                    className="rounded-lg border border-[var(--kwikz-navy-20)] px-3 py-1 text-xs font-bold text-kwikz-navy tabular-nums"
                  >
                    {t.common.attemptsLeft}: {attemptsLeft}
                  </span>
                </div>
                <div
                  data-testid="guess-live-score"
                  className="font-display text-xl font-black tabular-nums text-kwikz-navy"
                >
                  {formatMessage(t.guess.scoreOf15, { score: totalScore })}
                </div>
              </div>

              {/* SUBMODE A: PROGRESSIVE CLUES */}
              {submode === "clues" && (
                <div className="mt-5 space-y-3">
                  {(officialGame
                    ? currentOfficialRound?.cluesVisible ?? []
                    : currentGuestPlayer
                    ? currentGuestPlayer.clues
                        .slice(
                          0,
                          roundStatus === "active"
                            ? Math.min(3, attemptsUsed + 1)
                            : 3
                        )
                        .map((c) => c[locale])
                    : []
                  ).map((clueText, idx) => (
                    <div
                      key={idx}
                      className="kwikz-animate-in rounded-xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] p-4"
                    >
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--kwikz-navy-65)]">
                        {formatMessage(t.guess.clueNumber, { n: idx + 1 })}
                      </div>
                      <p className="mt-1 text-sm font-semibold text-kwikz-navy sm:text-base">
                        {clueText}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* SUBMODE B: CLUB CAREER PATH */}
              {submode === "clubs" && (
                <div className="mt-5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--kwikz-navy-65)]">
                    {t.guess.clubHistoryTitle}
                  </div>
                  <ol className="mt-3 flex flex-wrap items-center gap-2">
                    {(officialGame
                      ? currentOfficialRound?.clubHistory ?? []
                      : currentGuestPlayer?.clubHistory.map((ch) => ({
                          clubName: ch.clubName[locale],
                          periodLabel: ch.periodLabel,
                        })) ?? []
                    ).map((spell, idx) => (
                      <li
                        key={idx}
                        className="rounded-xl border border-[var(--kwikz-navy-20)] bg-[var(--kwikz-navy-06)] px-3.5 py-2"
                      >
                        <div className="text-sm font-extrabold text-kwikz-navy">
                          {spell.clubName}
                        </div>
                        <div className="text-xs font-medium tabular-nums text-[var(--kwikz-navy-65)]">
                          {spell.periodLabel}
                        </div>
                      </li>
                    ))}
                  </ol>

                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(officialGame
                      ? currentOfficialRound?.clubOptions ?? []
                      : (currentGuestRound?.optionPlayerIds ?? []).map((pid) => ({
                          playerId: pid,
                          name: playerMap.get(pid)?.name[locale] ?? "",
                        }))
                    ).map((opt) => {
                      const tried = (
                        officialGame
                          ? currentOfficialRound?.triedPlayerIds ?? []
                          : currentGuestRound?.triedPlayerIds ?? []
                      ).includes(opt.playerId);
                      const isTarget =
                        roundStatus !== "active" &&
                        (officialGame
                          ? currentOfficialRound?.revealedPlayer?.name === opt.name
                          : currentGuestRound?.playerId === opt.playerId);

                      return (
                        <button
                          key={opt.playerId}
                          type="button"
                          disabled={roundStatus !== "active" || tried || submitting}
                          onClick={() =>
                            isOfficial
                              ? handleOfficialSubmit({ selectedPlayerId: opt.playerId })
                              : handleGuestClubChoice(opt.playerId)
                          }
                          data-testid={`club-choice-${opt.playerId}`}
                          className={`kwikz-interactive flex min-h-[52px] items-center justify-between gap-2 rounded-xl border-2 px-4 py-3 text-start text-sm font-bold ${
                            isTarget
                              ? "border-kwikz-mint bg-kwikz-mint text-kwikz-navy"
                              : tried
                              ? "border-[var(--kwikz-navy-20)] bg-[var(--kwikz-navy-06)] text-[var(--kwikz-navy-65)] line-through"
                              : "border-[var(--kwikz-navy-20)] bg-kwikz-white text-kwikz-navy hover:border-kwikz-navy"
                          }`}
                        >
                          <span>{opt.name}</span>
                          {isTarget && (
                            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                          )}
                          {tried && !isTarget && (
                            <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* SUBMODE C: MYSTERY PHOTO */}
              {submode === "photo" && (
                <div className="mt-5 flex flex-col items-center gap-4">
                  {(() => {
                    const stage = getPhotoStageForAttempts(
                      attemptsUsed,
                      roundStatus !== "active"
                    );
                    const photoSrc = officialGame
                      ? currentOfficialRound?.photoUrl ?? ""
                      : currentGuestPlayer
                      ? stage === "clear"
                        ? currentGuestPlayer.photoClearMysteryPath
                        : stage === "light"
                        ? currentGuestPlayer.photoBlurLightPath
                        : stage === "medium"
                        ? currentGuestPlayer.photoBlurMediumPath
                        : currentGuestPlayer.photoBlurHeavyPath
                      : "";
                    const letters = officialGame
                      ? currentOfficialRound?.revealedLetters ?? []
                      : currentGuestPlayer && roundStatus === "active"
                      ? getRevealedLetters(
                          currentGuestPlayer.name[locale],
                          attemptsUsed
                        )
                      : [];
                    const stageLabel =
                      stage === "clear"
                        ? t.guess.photoClear
                        : stage === "light"
                        ? t.guess.photoBlurStage3
                        : stage === "medium"
                        ? t.guess.photoBlurStage2
                        : t.guess.photoBlurStage1;

                    return (
                      <>
                        <div className="relative h-64 w-64 overflow-hidden rounded-2xl border-2 border-[var(--kwikz-navy-20)] bg-[var(--kwikz-navy-06)] shadow-md">
                          {photoSrc && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={photoSrc}
                              alt={
                                roundStatus !== "active"
                                  ? officialGame
                                    ? currentOfficialRound?.revealedPlayer?.name ?? "Kwikz"
                                    : currentGuestPlayer?.name[locale] ?? "Kwikz"
                                  : t.home.guess.photoTitle
                              }
                              width={280}
                              height={280}
                              className="h-full w-full object-cover transition-opacity duration-300"
                            />
                          )}
                        </div>
                        <span className="rounded-full bg-[var(--kwikz-navy-06)] px-3 py-1 text-xs font-bold text-kwikz-navy">
                          {stageLabel}
                        </span>
                        {letters.length > 0 && roundStatus === "active" && (
                          <div
                            data-testid="mystery-revealed-letters"
                            className="kwikz-animate-in flex items-center gap-2 rounded-xl border border-kwikz-mint bg-[var(--kwikz-mint-12)] px-4 py-2 text-sm font-extrabold text-kwikz-navy"
                          >
                            <span>{t.guess.revealedLetters}:</span>
                            <span className="tracking-widest">
                              {letters.join(" • ")}
                            </span>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              {/* FREE-TEXT FORM FOR CLUES (A) & PHOTO (C) */}
              {(submode === "clues" || submode === "photo") &&
                roundStatus === "active" && (
                  <form
                    onSubmit={(e) => {
                      if (isOfficial) {
                        e.preventDefault();
                        handleOfficialSubmit({ guessText: inputValue });
                      } else {
                        handleGuestTextSubmit(e);
                      }
                    }}
                    className="mt-6 flex flex-col gap-3 sm:flex-row"
                  >
                    <input
                      type="text"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder={t.guess.inputPlaceholder}
                      aria-label={t.guess.inputPlaceholder}
                      data-testid="guess-text-input"
                      autoComplete="off"
                      className="min-h-[48px] flex-1 rounded-xl border-2 border-[var(--kwikz-navy-20)] bg-kwikz-white px-4 py-2.5 text-base font-semibold text-kwikz-navy placeholder:text-[var(--kwikz-navy-65)] focus:border-kwikz-navy"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      data-testid="guess-submit-btn"
                      className="kwikz-interactive inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-kwikz-mint px-6 py-2.5 text-sm font-extrabold text-kwikz-navy hover:bg-kwikz-mint-hover"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>{t.guess.submitGuess}</span>
                    </button>
                  </form>
                )}

              {feedbackError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-[var(--kwikz-navy-20)] bg-[var(--kwikz-navy-06)] px-3.5 py-2 text-xs font-bold text-kwikz-navy"
                >
                  {feedbackError}
                </p>
              )}

              {/* Previous tried texts on active round */}
              {roundStatus === "active" &&
                (officialGame
                  ? currentOfficialRound?.triedTexts ?? []
                  : currentGuestRound?.triedTexts ?? []
                ).length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                    {(officialGame
                      ? currentOfficialRound?.triedTexts ?? []
                      : currentGuestRound?.triedTexts ?? []
                    ).map((txt, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--kwikz-navy-20)] px-2.5 py-1 font-semibold text-kwikz-navy"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{txt}</span>
                      </span>
                    ))}
                  </div>
                )}

              {/* ROUND REVEAL PANEL */}
              {roundStatus !== "active" && (
                <div
                  data-testid="guess-round-reveal"
                  className="kwikz-animate-in mt-6 rounded-2xl border-2 border-kwikz-navy bg-[var(--kwikz-navy-06)] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-kwikz-navy">
                      {roundStatus === "correct" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-kwikz-mint px-3 py-1">
                          {t.common.correctLabel}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-kwikz-navy px-3 py-1 text-kwikz-white">
                          {t.common.incorrectLabel}
                        </span>
                      )}
                      <span className="tabular-nums">
                        {formatMessage(t.guess.pointsEarned, {
                          points: pointsEarned,
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={
                        officialGame
                          ? currentOfficialRound?.revealedPlayer?.photoPath ?? ""
                          : currentGuestPlayer?.photoPath ?? ""
                      }
                      alt={
                        officialGame
                          ? currentOfficialRound?.revealedPlayer?.name ?? ""
                          : currentGuestPlayer?.name[locale] ?? ""
                      }
                      width={280}
                      height={340}
                      className="h-20 w-16 rounded-xl object-cover object-top shadow"
                    />
                    <div>
                      <div className="text-xs font-bold uppercase text-[var(--kwikz-navy-65)]">
                        {t.guess.revealedAnswer}
                      </div>
                      <div className="font-display text-2xl font-black text-kwikz-navy">
                        {officialGame
                          ? currentOfficialRound?.revealedPlayer?.name
                          : currentGuestPlayer?.name[locale]}
                      </div>
                      <div className="text-xs font-semibold text-[var(--kwikz-navy-80)]">
                        {officialGame
                          ? `${currentOfficialRound?.revealedPlayer?.nationality} • ${
                              currentOfficialRound?.revealedPlayer?.isLegend
                                ? t.guess.legendBadge
                                : t.guess.currentBadge
                            }`
                          : currentGuestPlayer
                          ? `${currentGuestPlayer.nationality[locale]} • ${
                              currentGuestPlayer.isLegend
                                ? t.guess.legendBadge
                                : t.guess.currentBadge
                            }`
                          : ""}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={isOfficial ? handleOfficialNext : handleGuestNext}
                    data-testid="guess-next-btn"
                    className="kwikz-interactive mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-kwikz-mint px-6 py-2.5 text-sm font-extrabold text-kwikz-navy hover:bg-kwikz-mint-hover"
                  >
                    {activeIndex + 1 >= GUESS_ROUNDS_COUNT
                      ? t.common.seeResults
                      : t.common.nextRound}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
