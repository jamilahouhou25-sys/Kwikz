"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";
import { formatMessage } from "@/i18n";
import { QUIZ_QUESTIONS } from "@/lib/data/catalog";
import { LEAGUES } from "@/lib/data/leagues";
import {
  getRemainingSeconds,
  isQuizQuestionExpired,
  QUIZ_DURATION_SECONDS,
  selectQuizQuestions,
} from "@/lib/game-engine/quiz";
import type {
  LeagueFilter,
  QuizLength,
  QuizQuestionItem,
  QuizThemeFilter,
} from "@/lib/game-engine/types";
import {
  loadGuestStore,
  updateGuestStore,
  type GuestActiveQuiz,
  type GuestQuizRoundState,
} from "@/lib/guest-storage";

interface OfficialQuizRoundView {
  roundIndex: number;
  leagueId: string;
  difficulty: number;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  status: "pending" | "active" | "correct" | "incorrect" | "expired";
  selectedOptionId: string | null;
  correctOptionId: string | null;
  explanation: string | null;
  expiresAtMs: number | null;
}

interface OfficialQuizState {
  sessionId: string;
  sessionVersion: number;
  leagueFilter: LeagueFilter;
  themeFilter: QuizThemeFilter;
  length: QuizLength;
  currentIndex: number;
  completed: boolean;
  score: number;
  serverOffsetMs: number;
  rounds: OfficialQuizRoundView[];
}

function createFreshGuestQuiz(
  leagueFilter: LeagueFilter,
  themeFilter: QuizThemeFilter,
  length: QuizLength
): GuestActiveQuiz {
  const chosen = selectQuizQuestions(QUIZ_QUESTIONS, leagueFilter, themeFilter, length);
  const now = Date.now();
  const rounds: GuestQuizRoundState[] = chosen.map((q, idx) => {
    const shuffledOptions = [...q.options]
      .sort(() => Math.random() - 0.5)
      .map((o) => o.id);
    return {
      questionId: q.id,
      optionOrder: shuffledOptions,
      selectedOptionId: null,
      status: idx === 0 ? "active" : "pending",
      expiresAtMs: idx === 0 ? now + QUIZ_DURATION_SECONDS * 1000 : null,
    };
  });

  return {
    leagueFilter,
    themeFilter,
    length,
    rounds,
    currentIndex: 0,
    completed: false,
    updatedAt: new Date().toISOString(),
  };
}

export function QuizClient({
  resumeFlag,
  freshFlag,
}: {
  resumeFlag: boolean;
  freshFlag: boolean;
}) {
  const { locale, t, user } = useKwikz();
  const isOfficial = Boolean(user && user.emailVerified && user.status === "active");

  const [leagueFilter, setLeagueFilter] = useState<LeagueFilter>("all");
  const [themeFilter, setThemeFilter] = useState<QuizThemeFilter>("mixed");
  const [length, setLength] = useState<QuizLength>(5);

  const [guestQuiz, setGuestQuiz] = useState<GuestActiveQuiz | null>(null);
  const [officialQuiz, setOfficialQuiz] = useState<OfficialQuizState | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(QUIZ_DURATION_SECONDS);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const questionsById = useMemo(
    () => new Map(QUIZ_QUESTIONS.map((q) => [q.id, q])),
    []
  );
  const leaguesById = useMemo(
    () => new Map(LEAGUES.map((l) => [l.id, l])),
    []
  );

  // Resume check on mount
  useEffect(() => {
    let active = true;
    async function init() {
      if (isOfficial && !freshFlag) {
        try {
          const res = await fetch("/api/games/quiz", { cache: "no-store" });
          if (res.ok) {
            const data = (await res.json()) as {
              quiz: OfficialQuizState | null;
              serverNowMs?: number;
            };
            if (active && data.quiz) {
              const offset = data.serverNowMs ? data.serverNowMs - Date.now() : 0;
              setOfficialQuiz({ ...data.quiz, serverOffsetMs: offset });
              setLoading(false);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }

      if (!freshFlag) {
        const store = loadGuestStore();
        if (store.activeQuiz && (!store.activeQuiz.completed || resumeFlag)) {
          const qz = { ...store.activeQuiz };
          const cur = qz.rounds[qz.currentIndex];
          if (
            cur &&
            cur.status === "active" &&
            cur.expiresAtMs &&
            isQuizQuestionExpired(cur.expiresAtMs)
          ) {
            const updatedRounds = qz.rounds.map((r, i) =>
              i === qz.currentIndex ? { ...r, status: "expired" as const } : r
            );
            qz.rounds = updatedRounds;
            updateGuestStore((prev) => ({ ...prev, activeQuiz: qz }));
          }
          if (active) {
            setGuestQuiz(qz);
            setLoading(false);
            return;
          }
        }
      }

      if (active) setLoading(false);
      if (
        typeof window !== "undefined" &&
        (window.location.search.includes("fresh=") ||
          window.location.search.includes("resume="))
      ) {
        window.history.replaceState(null, "", window.location.pathname);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [freshFlag, isOfficial, resumeFlag]);

  // Refetch official quiz prompt/options in new locale if user switches language mid-game!
  useEffect(() => {
    if (!isOfficial || !officialQuiz) return;
    fetch(`/api/games/quiz?sessionId=${officialQuiz.sessionId}&locale=${locale}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { quiz?: OfficialQuizState; serverNowMs?: number } | null) => {
        if (data?.quiz) {
          const offset = data.serverNowMs ? data.serverNowMs - Date.now() : 0;
          setOfficialQuiz({ ...data.quiz, serverOffsetMs: offset });
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const handleStartQuiz = async () => {
    setErrorMsg(null);
    if (isOfficial) {
      setSubmitting(true);
      try {
        const res = await fetch("/api/games/quiz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leagueFilter,
            themeFilter,
            length,
            locale,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        if (!res.ok) throw new Error("Official quiz creation failed");
        const data = (await res.json()) as {
          quiz: OfficialQuizState;
          serverNowMs?: number;
        };
        const offset = data.serverNowMs ? data.serverNowMs - Date.now() : 0;
        setOfficialQuiz({ ...data.quiz, serverOffsetMs: offset });
        setGuestQuiz(null);
        setSubmitting(false);
        return;
      } catch {
        setSubmitting(false);
      }
    }

    const created = createFreshGuestQuiz(leagueFilter, themeFilter, length);
    updateGuestStore((prev) => ({ ...prev, activeQuiz: created }));
    setGuestQuiz(created);
  };

  // Persistent timer ticker (never based on CSS animation)
  const currentRoundStatus = officialQuiz
    ? officialQuiz.rounds[officialQuiz.currentIndex]?.status
    : guestQuiz?.rounds[guestQuiz.currentIndex]?.status;
  const currentExpiresAtMs = officialQuiz
    ? officialQuiz.rounds[officialQuiz.currentIndex]?.expiresAtMs ?? null
    : guestQuiz?.rounds[guestQuiz.currentIndex]?.expiresAtMs ?? null;
  const serverOffsetMs = officialQuiz?.serverOffsetMs ?? 0;

  const handleGuestExpire = useCallback(() => {
    if (!guestQuiz) return;
    const cur = guestQuiz.rounds[guestQuiz.currentIndex];
    if (!cur || cur.status !== "active") return;
    const nextRounds = guestQuiz.rounds.map((r, idx) =>
      idx === guestQuiz.currentIndex ? { ...r, status: "expired" as const } : r
    );
    const nextState: GuestActiveQuiz = {
      ...guestQuiz,
      rounds: nextRounds,
      updatedAt: new Date().toISOString(),
    };
    setGuestQuiz(nextState);
    updateGuestStore((prev) => ({ ...prev, activeQuiz: nextState }));
  }, [guestQuiz]);

  const handleOfficialExpire = useCallback(async () => {
    if (!officialQuiz || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/games/quiz", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "answer",
          sessionId: officialQuiz.sessionId,
          sessionVersion: officialQuiz.sessionVersion,
          roundIndex: officialQuiz.currentIndex,
          optionId: null,
          locale,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = (await res.json()) as {
        quiz?: OfficialQuizState;
        serverNowMs?: number;
      };
      if (res.ok && data.quiz) {
        const offset = data.serverNowMs ? data.serverNowMs - Date.now() : 0;
        setOfficialQuiz({ ...data.quiz, serverOffsetMs: offset });
      }
    } finally {
      setSubmitting(false);
    }
  }, [locale, officialQuiz, submitting]);

  useEffect(() => {
    if (currentRoundStatus !== "active" || !currentExpiresAtMs) return;

    const tick = () => {
      const alignedNow = Date.now() + serverOffsetMs;
      const rem = getRemainingSeconds(currentExpiresAtMs, alignedNow);
      setSecondsLeft(rem);
      if (isQuizQuestionExpired(currentExpiresAtMs, alignedNow, 0)) {
        if (officialQuiz) {
          handleOfficialExpire();
        } else if (guestQuiz) {
          handleGuestExpire();
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [
    currentExpiresAtMs,
    currentRoundStatus,
    guestQuiz,
    handleGuestExpire,
    handleOfficialExpire,
    officialQuiz,
    serverOffsetMs,
  ]);

  const handleSelectOption = async (optionId: string) => {
    if (submitting) return;

    if (officialQuiz) {
      const cur = officialQuiz.rounds[officialQuiz.currentIndex];
      if (!cur || cur.status !== "active") return;
      setSubmitting(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/games/quiz", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "answer",
            sessionId: officialQuiz.sessionId,
            sessionVersion: officialQuiz.sessionVersion,
            roundIndex: officialQuiz.currentIndex,
            optionId,
            locale,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const data = (await res.json()) as {
          quiz?: OfficialQuizState;
          serverNowMs?: number;
          error?: string;
        };
        if (res.ok && data.quiz) {
          const offset = data.serverNowMs ? data.serverNowMs - Date.now() : 0;
          setOfficialQuiz({ ...data.quiz, serverOffsetMs: offset });
        } else {
          setErrorMsg(data.error ?? t.common.errorGeneric);
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!guestQuiz) return;
    const cur = guestQuiz.rounds[guestQuiz.currentIndex];
    if (!cur || cur.status !== "active") return;
    const q = questionsById.get(cur.questionId);
    if (!q) return;

    const expired = cur.expiresAtMs ? isQuizQuestionExpired(cur.expiresAtMs) : false;
    const pickedOption = q.options.find((o) => o.id === optionId);
    const nextStatus: GuestQuizRoundState["status"] = expired
      ? "expired"
      : pickedOption?.isCorrect
      ? "correct"
      : "incorrect";

    const nextRounds = guestQuiz.rounds.map((r, idx) =>
      idx === guestQuiz.currentIndex
        ? { ...r, selectedOptionId: expired ? null : optionId, status: nextStatus }
        : r
    );

    const nextState: GuestActiveQuiz = {
      ...guestQuiz,
      rounds: nextRounds,
      updatedAt: new Date().toISOString(),
    };
    setGuestQuiz(nextState);
    updateGuestStore((prev) => ({ ...prev, activeQuiz: nextState }));
  };

  const handleNextQuestion = async () => {
    if (submitting) return;
    if (officialQuiz) {
      setSubmitting(true);
      try {
        const res = await fetch("/api/games/quiz", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "next",
            sessionId: officialQuiz.sessionId,
            sessionVersion: officialQuiz.sessionVersion,
            locale,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const data = (await res.json()) as {
          quiz?: OfficialQuizState;
          serverNowMs?: number;
        };
        if (res.ok && data.quiz) {
          const offset = data.serverNowMs ? data.serverNowMs - Date.now() : 0;
          setOfficialQuiz({ ...data.quiz, serverOffsetMs: offset });
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!guestQuiz) return;
    const nextIdx = guestQuiz.currentIndex + 1;
    if (nextIdx >= guestQuiz.rounds.length) {
      const score = guestQuiz.rounds.filter((r) => r.status === "correct").length;
      const total = guestQuiz.rounds.length;
      const formatKey = `${guestQuiz.leagueFilter}:${guestQuiz.themeFilter}:${total}`;
      const completedState: GuestActiveQuiz = {
        ...guestQuiz,
        completed: true,
        updatedAt: new Date().toISOString(),
      };
      setGuestQuiz(completedState);
      updateGuestStore((prev) => {
        const existingBest = prev.bestQuiz[formatKey]?.score ?? -1;
        return {
          ...prev,
          activeQuiz: null,
          bestQuiz:
            score > existingBest
              ? {
                  ...prev.bestQuiz,
                  [formatKey]: {
                    score,
                    total,
                    leagueFilter: guestQuiz.leagueFilter,
                    themeFilter: guestQuiz.themeFilter,
                    dateIso: new Date().toISOString(),
                  },
                }
              : prev.bestQuiz,
          history: [
            {
              id: crypto.randomUUID(),
              mode: "quiz" as const,
              scoreDisplay: `${score} / ${total}`,
              numericScore: score,
              maxScore: total,
              metaLabel: `${guestQuiz.leagueFilter} • ${guestQuiz.themeFilter} • ${total}Q`,
              dateIso: new Date().toISOString(),
            },
            ...prev.history,
          ].slice(0, 40),
        };
      });
      return;
    }

    const now = Date.now();
    const nextRounds = guestQuiz.rounds.map((r, idx) =>
      idx === nextIdx
        ? {
            ...r,
            status: "active" as const,
            expiresAtMs: now + QUIZ_DURATION_SECONDS * 1000,
          }
        : r
    );
    const nextState: GuestActiveQuiz = {
      ...guestQuiz,
      currentIndex: nextIdx,
      rounds: nextRounds,
      updatedAt: new Date().toISOString(),
    };
    setGuestQuiz(nextState);
    updateGuestStore((prev) => ({ ...prev, activeQuiz: nextState }));
  };

  const handleResetToConfig = () => {
    updateGuestStore((prev) => ({ ...prev, activeQuiz: null }));
    setGuestQuiz(null);
    setOfficialQuiz(null);
    setErrorMsg(null);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center text-kwikz-navy">
        <p className="text-base font-semibold">{t.common.loading}</p>
      </div>
    );
  }

  const activeSession = officialQuiz ?? guestQuiz;
  const isCompleted = activeSession?.completed ?? false;

  // Build unified round view for current question
  const currentGuestRound = guestQuiz?.rounds[guestQuiz.currentIndex];
  const currentGuestQuestion: QuizQuestionItem | undefined = currentGuestRound
    ? questionsById.get(currentGuestRound.questionId)
    : undefined;
  const currentOfficialRound = officialQuiz?.rounds[officialQuiz.currentIndex];

  const totalQuestions = activeSession?.rounds.length ?? length;
  const currentIdx = activeSession?.currentIndex ?? 0;

  const progressPct = Math.max(
    0,
    Math.min(100, (secondsLeft / QUIZ_DURATION_SECONDS) * 100)
  );

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] py-8 text-kwikz-white">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/#modes"
            className="kwikz-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--kwikz-white-24)] bg-[var(--kwikz-white-07)] px-3 py-1.5 text-xs font-bold text-kwikz-white hover:bg-[var(--kwikz-white-14)]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t.common.backHome}</span>
          </Link>

          {activeSession && (
            <button
              type="button"
              onClick={handleResetToConfig}
              className="kwikz-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--kwikz-white-24)] px-3 py-1.5 text-xs font-bold text-kwikz-white hover:bg-[var(--kwikz-white-14)]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.home.startNewButton}</span>
            </button>
          )}
        </div>

        <div className="rounded-2xl bg-kwikz-white p-5 text-kwikz-navy shadow-xl sm:p-8">
          {!isOfficial && (
            <div className="mb-4 rounded-xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] px-3.5 py-2 text-xs font-medium text-kwikz-navy">
              {t.common.guestRecordNotice}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-kwikz-navy bg-[var(--kwikz-navy-06)] px-4 py-2.5 text-xs font-bold text-kwikz-navy"
            >
              {errorMsg}
            </div>
          )}

          {/* SETUP SCREEN */}
          {!activeSession && (
            <div className="kwikz-animate-in">
              <h1 className="font-display text-3xl font-extrabold text-kwikz-navy">
                {t.quiz.setupTitle}
              </h1>

              <div className="mt-6 space-y-6">
                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--kwikz-navy-65)]">
                    {t.quiz.leagueLabel}
                  </label>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => setLeagueFilter("all")}
                      data-testid="quiz-league-all"
                      className={`kwikz-interactive rounded-xl border-2 px-3 py-2.5 text-start text-sm font-bold ${
                        leagueFilter === "all"
                          ? "border-kwikz-mint bg-[var(--kwikz-mint-12)] text-kwikz-navy"
                          : "border-[var(--kwikz-navy-12)] bg-kwikz-white text-kwikz-navy hover:border-kwikz-navy"
                      }`}
                    >
                      {t.quiz.allFiveLeagues}
                    </button>
                    {LEAGUES.map((lg) => (
                      <button
                        key={lg.id}
                        type="button"
                        onClick={() => setLeagueFilter(lg.id)}
                        data-testid={`quiz-league-${lg.id}`}
                        className={`kwikz-interactive rounded-xl border-2 px-3 py-2.5 text-start text-sm font-bold ${
                          leagueFilter === lg.id
                            ? "border-kwikz-mint bg-[var(--kwikz-mint-12)] text-kwikz-navy"
                            : "border-[var(--kwikz-navy-12)] bg-kwikz-white text-kwikz-navy hover:border-kwikz-navy"
                        }`}
                      >
                        {lg.name[locale]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--kwikz-navy-65)]">
                    {t.quiz.themeLabel}
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(
                      [
                        { key: "recent", label: t.quiz.themeRecent },
                        { key: "history", label: t.quiz.themeHistory },
                        { key: "mixed", label: t.quiz.themeMixed },
                      ] as const
                    ).map((th) => (
                      <button
                        key={th.key}
                        type="button"
                        onClick={() => setThemeFilter(th.key)}
                        data-testid={`quiz-theme-${th.key}`}
                        className={`kwikz-interactive rounded-xl border-2 px-3 py-2.5 text-center text-sm font-bold ${
                          themeFilter === th.key
                            ? "border-kwikz-mint bg-[var(--kwikz-mint-12)] text-kwikz-navy"
                            : "border-[var(--kwikz-navy-12)] bg-kwikz-white text-kwikz-navy hover:border-kwikz-navy"
                        }`}
                      >
                        {th.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[var(--kwikz-navy-65)]">
                    {t.quiz.lengthLabel}
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {([5, 10, 20] as const).map((len) => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => setLength(len)}
                        data-testid={`quiz-length-${len}`}
                        className={`kwikz-interactive rounded-xl border-2 px-3 py-2.5 text-center text-sm font-extrabold tabular-nums ${
                          length === len
                            ? "border-kwikz-mint bg-[var(--kwikz-mint-12)] text-kwikz-navy"
                            : "border-[var(--kwikz-navy-12)] bg-kwikz-white text-kwikz-navy hover:border-kwikz-navy"
                        }`}
                      >
                        {len}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleStartQuiz}
                  data-testid="quiz-start-btn"
                  className="kwikz-interactive inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-kwikz-mint px-6 py-3 text-base font-extrabold text-kwikz-navy hover:bg-kwikz-mint-hover"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>{t.quiz.startQuiz}</span>
                </button>
              </div>
            </div>
          )}

          {/* ACTIVE QUESTION SCREEN */}
          {activeSession && !isCompleted && (
            <div>
              {(() => {
                const status = officialQuiz
                  ? currentOfficialRound?.status ?? "active"
                  : currentGuestRound?.status ?? "active";

                const leagueId = officialQuiz
                  ? currentOfficialRound?.leagueId ?? "ligue-1"
                  : currentGuestQuestion?.leagueId ?? "ligue-1";
                const difficulty = officialQuiz
                  ? currentOfficialRound?.difficulty ?? 1
                  : currentGuestQuestion?.difficulty ?? 1;
                const promptText = officialQuiz
                  ? currentOfficialRound?.prompt ?? ""
                  : currentGuestQuestion?.prompt[locale] ?? "";

                const options = officialQuiz
                  ? currentOfficialRound?.options ?? []
                  : currentGuestRound && currentGuestQuestion
                  ? currentGuestRound.optionOrder
                      .map((oid) =>
                        currentGuestQuestion.options.find((o) => o.id === oid)
                      )
                      .filter(Boolean)
                      .map((o) => ({ id: o!.id, text: o!.text[locale] }))
                  : [];

                const selectedOptId = officialQuiz
                  ? currentOfficialRound?.selectedOptionId ?? null
                  : currentGuestRound?.selectedOptionId ?? null;

                const correctOptId = officialQuiz
                  ? currentOfficialRound?.correctOptionId ?? null
                  : status !== "active" && currentGuestQuestion
                  ? currentGuestQuestion.options.find((o) => o.isCorrect)?.id ?? null
                  : null;

                const explanationText = officialQuiz
                  ? currentOfficialRound?.explanation ?? null
                  : status !== "active" && currentGuestQuestion
                  ? currentGuestQuestion.explanation[locale]
                  : null;

                const leagueName =
                  leaguesById.get(leagueId as QuizQuestionItem["leagueId"])?.name[
                    locale
                  ] ?? leagueId;

                return (
                  <div className="kwikz-animate-in">
                    {/* Header + persistent countdown bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          data-testid="quiz-progress-badge"
                          className="rounded-lg bg-kwikz-navy px-3 py-1 text-xs font-extrabold tabular-nums text-kwikz-white"
                        >
                          {formatMessage(t.quiz.questionOf, {
                            current: currentIdx + 1,
                            total: totalQuestions,
                          })}
                        </span>
                        <span className="rounded-lg border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] px-2.5 py-1 text-xs font-bold text-kwikz-navy">
                          {leagueName}
                        </span>
                        <span className="rounded-lg border border-[var(--kwikz-navy-12)] px-2.5 py-1 text-xs font-semibold text-[var(--kwikz-navy-65)]">
                          {formatMessage(t.quiz.difficultyLevel, { n: difficulty })}
                        </span>
                      </div>

                      <div
                        data-testid="quiz-timer-readout"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--kwikz-navy-06)] px-3 py-1 text-sm font-black tabular-nums text-kwikz-navy"
                      >
                        <Clock className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {status === "active"
                            ? formatMessage(t.quiz.secondsLeft, { seconds: secondsLeft })
                            : status === "expired"
                            ? t.common.expiredLabel
                            : "0 s"}
                        </span>
                      </div>
                    </div>

                    {/* Smooth progress bar driven by persistent deadline */}
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={QUIZ_DURATION_SECONDS}
                      aria-valuenow={status === "active" ? secondsLeft : 0}
                      className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--kwikz-navy-12)]"
                    >
                      <div
                        className="h-full rounded-full bg-kwikz-mint transition-[width] duration-200 ease-linear"
                        style={{
                          width: `${status === "active" ? progressPct : 0}%`,
                        }}
                      />
                    </div>

                    <h2
                      data-testid="quiz-question-prompt"
                      className="mt-6 text-lg font-extrabold leading-snug text-kwikz-navy sm:text-xl"
                    >
                      {promptText}
                    </h2>

                    <div className="mt-5 space-y-3">
                      {options.map((opt) => {
                        const isPicked = selectedOptId === opt.id;
                        const isCorrect =
                          status !== "active" && correctOptId === opt.id;
                        const isWrongPicked =
                          status !== "active" && isPicked && !isCorrect;

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={status !== "active" || submitting}
                            onClick={() => handleSelectOption(opt.id)}
                            data-testid={`quiz-option-${opt.id}`}
                            className={`kwikz-interactive flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-start text-sm font-bold sm:text-base ${
                              isCorrect
                                ? "border-kwikz-mint bg-kwikz-mint text-kwikz-navy"
                                : isWrongPicked
                                ? "border-kwikz-navy bg-kwikz-navy text-kwikz-white"
                                : "border-[var(--kwikz-navy-20)] bg-kwikz-white text-kwikz-navy hover:border-kwikz-navy disabled:opacity-75"
                            }`}
                          >
                            <span>{opt.text}</span>
                            {isCorrect && (
                              <CheckCircle2
                                className="h-5 w-5 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            {isWrongPicked && (
                              <XCircle
                                className="h-5 w-5 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Immediate Feedback & Next Button */}
                    {status !== "active" && (
                      <div
                        data-testid="quiz-answer-feedback"
                        className="kwikz-animate-in mt-6 rounded-2xl border-2 border-kwikz-navy bg-[var(--kwikz-navy-06)] p-4 sm:p-5"
                      >
                        <div className="flex items-center gap-2 text-sm font-extrabold">
                          {status === "correct" && (
                            <span className="rounded-lg bg-kwikz-mint px-3 py-1 text-kwikz-navy">
                              {t.common.correctLabel}
                            </span>
                          )}
                          {status === "incorrect" && (
                            <span className="rounded-lg bg-kwikz-navy px-3 py-1 text-kwikz-white">
                              {t.common.incorrectLabel}
                            </span>
                          )}
                          {status === "expired" && (
                            <span className="rounded-lg bg-kwikz-navy px-3 py-1 text-kwikz-white">
                              {t.common.expiredLabel}
                            </span>
                          )}
                        </div>

                        {explanationText && (
                          <p className="mt-3 text-sm leading-relaxed text-kwikz-navy">
                            {explanationText}
                          </p>
                        )}

                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleNextQuestion}
                          data-testid="quiz-next-btn"
                          className="kwikz-interactive mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-kwikz-mint px-6 py-2.5 text-sm font-extrabold text-kwikz-navy hover:bg-kwikz-mint-hover"
                        >
                          {currentIdx + 1 >= totalQuestions
                            ? t.quiz.finishQuiz
                            : t.quiz.nextQuestion}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* FINAL SCORE & FULL REVIEW */}
          {activeSession && isCompleted && (
            <div className="kwikz-animate-in">
              <h1 className="font-display text-3xl font-extrabold text-kwikz-navy">
                {t.quiz.reviewTitle}
              </h1>

              {(() => {
                const score = officialQuiz
                  ? officialQuiz.score
                  : guestQuiz?.rounds.filter((r) => r.status === "correct").length ?? 0;

                return (
                  <>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-kwikz-navy p-5 text-kwikz-white">
                      <div
                        data-testid="quiz-final-score"
                        className="font-display text-3xl font-black tabular-nums text-kwikz-mint sm:text-4xl"
                      >
                        {formatMessage(t.quiz.finalScore, {
                          score,
                          total: totalQuestions,
                        })}
                      </div>
                      <span className="rounded-xl bg-kwikz-white px-3 py-1.5 text-xs font-bold text-kwikz-navy">
                        {isOfficial ? t.common.savedCloud : t.common.savedLocal}
                      </span>
                    </div>

                    <div className="mt-6 space-y-4">
                      {activeSession.rounds.map((r, idx) => {
                        const offR = officialQuiz
                          ? (r as OfficialQuizRoundView)
                          : null;
                        const gR = guestQuiz ? (r as GuestQuizRoundState) : null;
                        const gQ = gR ? questionsById.get(gR.questionId) : null;

                        const prompt = offR ? offR.prompt : gQ?.prompt[locale] ?? "";
                        const status = offR ? offR.status : gR?.status ?? "expired";
                        const yourAns = offR
                          ? offR.options.find((o) => o.id === offR.selectedOptionId)
                              ?.text ?? null
                          : gQ?.options.find((o) => o.id === gR?.selectedOptionId)
                              ?.text[locale] ?? null;
                        const correctAns = offR
                          ? offR.options.find((o) => o.id === offR.correctOptionId)
                              ?.text ?? ""
                          : gQ?.options.find((o) => o.isCorrect)?.text[locale] ?? "";
                        const explanation = offR
                          ? offR.explanation ?? ""
                          : gQ?.explanation[locale] ?? "";

                        return (
                          <article
                            key={idx}
                            className="rounded-2xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-[var(--kwikz-navy-65)]">
                                #{idx + 1}
                              </span>
                              <span
                                className={`rounded-lg px-2.5 py-0.5 text-xs font-extrabold ${
                                  status === "correct"
                                    ? "bg-kwikz-mint text-kwikz-navy"
                                    : "bg-kwikz-navy text-kwikz-white"
                                }`}
                              >
                                {status === "correct"
                                  ? t.common.correctLabel
                                  : status === "expired"
                                  ? t.common.expiredLabel
                                  : t.common.incorrectLabel}
                              </span>
                            </div>
                            <h3 className="mt-2 font-bold text-kwikz-navy">
                              {prompt}
                            </h3>
                            <div className="mt-2 space-y-1 text-xs">
                              <p>
                                <span className="font-bold">{t.quiz.yourAnswer}: </span>
                                <span>{yourAns ?? t.quiz.noAnswerExpired}</span>
                              </p>
                              <p>
                                <span className="font-bold">
                                  {t.quiz.correctAnswerIs}:{" "}
                                </span>
                                <span className="font-extrabold">{correctAns}</span>
                              </p>
                              <p className="pt-1 text-[var(--kwikz-navy-80)]">
                                <span className="font-bold">
                                  {t.quiz.explanationLabel}:{" "}
                                </span>
                                {explanation}
                              </p>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    <div className="mt-6 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={handleResetToConfig}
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
                  </>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
