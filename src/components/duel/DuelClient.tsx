"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Copy,
  Play,
  RotateCcw,
  Swords,
  Users,
  XCircle,
} from "lucide-react";
import { AvatarBadge } from "@/components/profile/AvatarBadge";
import { useKwikz } from "@/components/providers/KwikzContext";
import { formatMessage } from "@/i18n";
import { LEAGUES } from "@/lib/data/leagues";
import { getRemainingSeconds, QUIZ_DURATION_SECONDS } from "@/lib/game-engine/quiz";
import type { LeagueFilter, QuizLength, QuizThemeFilter } from "@/lib/game-engine/types";
import type { DuelRoomPublicView } from "@/lib/server/duel-service";
import { createBrowserSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function DuelLobbyClient() {
  const { locale, t, user } = useKwikz();
  const router = useRouter();
  const isOfficial = Boolean(user && user.emailVerified && user.status === "active");

  const [leagueFilter, setLeagueFilter] = useState<LeagueFilter>("all");
  const [themeFilter, setThemeFilter] = useState<QuizThemeFilter>("mixed");
  const [questionCount, setQuestionCount] = useState<QuizLength>(5);
  const [inviteCode, setInviteCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOfficial) {
    return (
      <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-12 text-kwikz-white">
        <div className="mx-auto max-w-xl rounded-2xl bg-kwikz-white p-8 text-center text-kwikz-navy shadow-2xl">
          <Swords className="mx-auto mb-3 h-10 w-10 text-kwikz-navy" aria-hidden="true" />
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight">
            {t.duel.title}
          </h1>
          <p className="mt-2 text-sm text-[var(--kwikz-navy-75)]">{t.duel.authRequired}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/auth/login?next=/duel"
              className="rounded-xl bg-kwikz-mint px-6 py-2.5 text-sm font-extrabold text-kwikz-navy shadow"
            >
              {t.nav.signIn}
            </Link>
            <Link
              href="/play/quiz"
              className="rounded-xl border border-[var(--kwikz-navy-20)] px-5 py-2.5 text-sm font-bold text-kwikz-navy"
            >
              {t.home.quiz.title}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/duel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          leagueFilter,
          themeFilter,
          questionCount,
        }),
      });
      const data = (await res.json()) as { roomId?: string; error?: string };
      if (!res.ok || !data.roomId) {
        setErrorMsg(data.error ?? t.common.errorGeneric);
      } else {
        router.push(`/duel/${data.roomId}`);
      }
    } catch {
      setErrorMsg(t.common.offlineWarning);
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/duel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "join",
          inviteCode: inviteCode.trim().toUpperCase(),
        }),
      });
      const data = (await res.json()) as { roomId?: string; error?: string };
      if (!res.ok || !data.roomId) {
        setErrorMsg(data.error ?? t.common.errorGeneric);
      } else {
        router.push(`/duel/${data.roomId}`);
      }
    } catch {
      setErrorMsg(t.common.offlineWarning);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-10 text-kwikz-white">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="text-center">
          <div className="inline-flex items-center gap-2 text-kwikz-mint">
            <Swords className="h-6 w-6" aria-hidden="true" />
            <h1 className="font-display text-3xl font-extrabold uppercase tracking-tight text-kwikz-white">
              {t.duel.title}
            </h1>
          </div>
          <p className="mt-1 text-sm text-[var(--kwikz-white-78)]">{t.duel.subtitle}</p>
        </div>

        {errorMsg && (
          <div role="alert" className="mx-auto max-w-2xl rounded-xl border border-kwikz-mint bg-kwikz-white px-4 py-3 text-xs font-bold text-kwikz-navy">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <form
            onSubmit={handleCreate}
            className="space-y-4 rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-2xl"
          >
            <h2 className="font-display text-xl font-extrabold uppercase">
              {t.duel.createTitle}
            </h2>

            <label className="block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
              {t.quiz.leagueLabel}
              <select
                value={leagueFilter}
                onChange={(e) => setLeagueFilter(e.target.value as LeagueFilter)}
                className="mt-1 block w-full rounded-xl border border-[var(--kwikz-navy-20)] px-3 py-2 text-sm font-semibold text-kwikz-navy"
              >
                <option value="all">{t.quiz.allFiveLeagues}</option>
                {LEAGUES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name[locale]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
              {t.quiz.themeLabel}
              <select
                value={themeFilter}
                onChange={(e) => setThemeFilter(e.target.value as QuizThemeFilter)}
                className="mt-1 block w-full rounded-xl border border-[var(--kwikz-navy-20)] px-3 py-2 text-sm font-semibold text-kwikz-navy"
              >
                <option value="mixed">{t.quiz.themeMixed}</option>
                <option value="recent">{t.quiz.themeRecent}</option>
                <option value="history">{t.quiz.themeHistory}</option>
              </select>
            </label>

            <div>
              <span className="mb-1.5 block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
                {t.quiz.lengthLabel}
              </span>
              <div className="flex gap-2">
                {([5, 10, 20] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setQuestionCount(n)}
                    aria-pressed={questionCount === n}
                    className={`flex-1 rounded-xl px-3 py-2 text-xs font-extrabold ${
                      questionCount === n
                        ? "bg-kwikz-navy text-kwikz-white"
                        : "border border-[var(--kwikz-navy-20)] text-kwikz-navy"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="kwikz-interactive w-full rounded-xl bg-kwikz-mint px-5 py-3 text-sm font-extrabold text-kwikz-navy shadow hover:bg-[var(--kwikz-mint-hover)] disabled:opacity-50"
            >
              {t.duel.createCta}
            </button>
          </form>

          <form
            onSubmit={handleJoin}
            className="flex flex-col justify-between space-y-4 rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-2xl"
          >
            <div className="space-y-4">
              <h2 className="font-display text-xl font-extrabold uppercase">
                {t.duel.joinTitle}
              </h2>
              <label className="block text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
                {t.duel.inviteCodeLabel}
                <input
                  type="text"
                  required
                  minLength={6}
                  maxLength={8}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder={t.duel.codePlaceholder}
                  className="mt-1 block w-full rounded-xl border border-[var(--kwikz-navy-20)] px-3.5 py-2.5 font-display text-lg font-extrabold tracking-widest text-kwikz-navy uppercase"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="kwikz-interactive w-full rounded-xl bg-kwikz-navy px-5 py-3 text-sm font-extrabold text-kwikz-white hover:opacity-90 disabled:opacity-50"
            >
              {t.duel.joinCta}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function DuelRoomClient({ roomId }: { roomId: string }) {
  const { locale, t, user } = useKwikz();
  const router = useRouter();
  const [room, setRoom] = useState<DuelRoomPublicView | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(QUIZ_DURATION_SECONDS);
  const [transitionLeft, setTransitionLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(`/api/duel?roomId=${roomId}&locale=${locale}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const errData = (await res.json()) as { error?: string };
        setErrorMsg(errData.error ?? t.common.errorGeneric);
        return;
      }
      const data = (await res.json()) as { room: DuelRoomPublicView };
      setServerOffsetMs(data.room.serverNowMs - Date.now());
      setRoom(data.room);
      if (data.room.rematchRoomId && data.room.rematchRoomId !== roomId) {
        router.push(`/duel/${data.room.rematchRoomId}`);
      }
    } catch {
      // Keep polling
    }
  }, [locale, roomId, router, t.common.errorGeneric]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchState();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchState]);

  // Supabase Realtime updates + resilient heartbeat / fallback poll every 2.5s
  useEffect(() => {
    const interval = window.setInterval(() => {
      fetchState();
    }, 2500);

    let channelCleanup: (() => void) | null = null;
    if (isSupabaseConfigured()) {
      const supabase = createBrowserSupabaseClient();
      const channel = supabase
        .channel(`duel:${roomId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "duel_rooms", filter: `id=eq.${roomId}` },
          () => fetchState()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "duel_members", filter: `room_id=eq.${roomId}` },
          () => fetchState()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "duel_rounds", filter: `room_id=eq.${roomId}` },
          () => fetchState()
        )
        .subscribe();

      channelCleanup = () => {
        supabase.removeChannel(channel);
      };
    }

    return () => {
      window.clearInterval(interval);
      channelCleanup?.();
    };
  }, [fetchState, roomId]);

  // Local high-frequency ticker synchronized with server clock
  useEffect(() => {
    const cur = room?.currentRound;
    if (!cur || room?.status !== "in_progress") return;

    const tick = () => {
      const alignedNow = Date.now() + serverOffsetMs;
      if (cur.expiresAtMs && !cur.revealed) {
        setSecondsLeft(getRemainingSeconds(cur.expiresAtMs, alignedNow));
      }
      if (cur.revealed && cur.nextRoundAtMs) {
        const rem = Math.max(0, Math.ceil((cur.nextRoundAtMs - alignedNow) / 1000));
        setTransitionLeft(rem);
        if (rem === 0) {
          fetchState();
        }
      } else {
        setTransitionLeft(null);
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [fetchState, room?.currentRound, room?.status, serverOffsetMs]);

  const sendPatch = async (payload: Record<string, unknown>) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/duel", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, roomId, locale }),
      });
      const data = (await res.json()) as {
        room?: DuelRoomPublicView;
        nextRoomId?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? t.common.errorGeneric);
      } else if (data.nextRoomId) {
        router.push(`/duel/${data.nextRoomId}`);
      } else if (data.room) {
        setServerOffsetMs(data.room.serverNowMs - Date.now());
        setRoom(data.room);
      }
    } catch {
      setErrorMsg(t.common.offlineWarning);
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="p-8 text-center">
        <Link href={`/auth/login?next=/duel/${roomId}`} className="underline">
          {t.nav.signIn}
        </Link>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-12 text-center text-kwikz-white">
        <p className="text-sm font-bold">{errorMsg ?? t.common.loading}</p>
      </div>
    );
  }

  const me = room.members.find((m) => m.userId === user.id);
  const opponent = room.members.find((m) => m.userId !== user.id);
  const isHost = room.hostUserId === user.id;
  const bothReady = room.members.length === 2 && room.members.every((m) => m.isReady);

  return (
    <div className="kwikz-stadium-bg min-h-[calc(100dvh-140px)] px-4 py-8 text-kwikz-white">
      <div className="mx-auto max-w-3xl space-y-5">
        {/* Top scoreboard */}
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[var(--kwikz-white-18)] bg-[var(--kwikz-white-07)] p-4">
          {room.members.map((m) => (
            <div
              key={m.userId}
              className="flex items-center justify-between gap-2 rounded-xl bg-kwikz-white px-3.5 py-2.5 text-kwikz-navy"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AvatarBadge avatarId={m.avatarId} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold">{m.username}</p>
                  {m.graceSecondsLeft !== null && (
                    <p className="text-[11px] font-bold text-[var(--kwikz-navy-70)]">
                      {formatMessage(t.duel.graceNotice, { seconds: m.graceSecondsLeft })}
                    </p>
                  )}
                </div>
              </div>
              <span className="font-display text-2xl font-extrabold">{m.score}</span>
            </div>
          ))}
        </div>

        {errorMsg && (
          <p role="alert" className="rounded-xl bg-kwikz-white px-4 py-2 text-xs font-bold text-kwikz-navy">
            {errorMsg}
          </p>
        )}

        {/* LOBBY */}
        {room.status === "lobby" && (
          <div className="rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-2xl sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--kwikz-navy-12)] pb-5">
              <div>
                <p className="text-xs font-bold uppercase text-[var(--kwikz-navy-65)]">
                  {t.duel.inviteCodeLabel}
                </p>
                <p className="font-display text-4xl font-extrabold tracking-widest">
                  {room.inviteCode}
                </p>
                <p className="mt-1 text-xs text-[var(--kwikz-navy-70)]">{t.duel.shareHint}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(room.inviteCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--kwikz-navy-20)] px-4 py-2 text-xs font-bold text-kwikz-navy"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                {copied ? t.common.copied : t.common.copy}
              </button>
            </div>

            <div className="my-5 space-y-2.5">
              {room.members.map((m) => (
                <div
                  key={m.userId}
                  className="flex items-center justify-between rounded-xl border border-[var(--kwikz-navy-15)] p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <AvatarBadge avatarId={m.avatarId} size="sm" />
                    <span className="text-sm font-bold">{m.username}</span>
                  </div>
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                      m.isReady
                        ? "bg-kwikz-mint text-kwikz-navy"
                        : "bg-[var(--kwikz-navy-08)] text-kwikz-navy"
                    }`}
                  >
                    {m.isReady ? t.duel.readyDone : t.common.loading}
                  </span>
                </div>
              ))}
              {!opponent && (
                <div className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--kwikz-navy-25)] p-3 text-xs font-semibold text-[var(--kwikz-navy-70)]">
                  <Users className="h-4 w-4" aria-hidden="true" />
                  <span>{t.duel.waitingOpponent}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => sendPatch({ action: "ready", isReady: !me?.isReady })}
                className="rounded-xl border border-kwikz-navy px-5 py-2.5 text-sm font-extrabold text-kwikz-navy"
              >
                {me?.isReady ? t.duel.readyDone : t.duel.readyButton}
              </button>

              {isHost && (
                <button
                  type="button"
                  disabled={busy || !bothReady}
                  onClick={() => sendPatch({ action: "start" })}
                  className="inline-flex items-center gap-2 rounded-xl bg-kwikz-mint px-6 py-2.5 text-sm font-extrabold text-kwikz-navy shadow disabled:opacity-40"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  {t.duel.startDuel}
                </button>
              )}
            </div>
          </div>
        )}

        {/* IN PROGRESS ROUND */}
        {room.status === "in_progress" && room.currentRound && (
          <div className="rounded-2xl bg-kwikz-white p-6 text-kwikz-navy shadow-2xl sm:p-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase text-[var(--kwikz-navy-70)]">
              <span>
                {formatMessage(t.quiz.questionOf, {
                  current: room.currentRound.roundIndex + 1,
                  total: room.questionCount,
                })}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-kwikz-navy px-2.5 py-1 text-kwikz-white">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatMessage(t.quiz.secondsLeft, { seconds: secondsLeft })}
              </span>
            </div>

            <div className="mb-3 rounded-lg bg-[var(--kwikz-navy-06)] px-3 py-1.5 text-xs font-bold text-kwikz-navy">
              {room.currentRound.opponentAnswered
                ? t.duel.opponentAnswered
                : t.duel.opponentThinking}
            </div>

            <h2 className="mb-5 font-display text-xl font-extrabold sm:text-2xl">
              {room.currentRound.prompt}
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {room.currentRound.options.map((opt) => {
                const isMine = room.currentRound?.mySelectedOptionId === opt.id;
                const isCorrect =
                  room.currentRound?.revealed && room.currentRound?.correctOptionId === opt.id;
                const isWrongPicked =
                  room.currentRound?.revealed && isMine && !isCorrect;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={
                      busy ||
                      Boolean(room.currentRound?.mySelectedOptionId) ||
                      Boolean(room.currentRound?.revealed)
                    }
                    onClick={() =>
                      sendPatch({
                        action: "answer",
                        roundIndex: room.currentRound?.roundIndex ?? 0,
                        optionId: opt.id,
                      })
                    }
                    className={`kwikz-interactive flex items-center justify-between rounded-xl border-2 px-4 py-3 text-start text-sm font-bold ${
                      isCorrect
                        ? "border-kwikz-mint bg-[var(--kwikz-mint-20)] text-kwikz-navy"
                        : isWrongPicked
                        ? "border-kwikz-navy bg-[var(--kwikz-navy-12)] text-kwikz-navy"
                        : isMine
                        ? "border-kwikz-navy bg-kwikz-navy text-kwikz-white"
                        : "border-[var(--kwikz-navy-15)] bg-kwikz-white text-kwikz-navy hover:border-kwikz-navy"
                    }`}
                  >
                    <span>{opt.text}</span>
                    {isCorrect && <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />}
                    {isWrongPicked && <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            {room.currentRound.revealed && (
              <div className="mt-5 space-y-2 rounded-xl border border-kwikz-mint bg-[var(--kwikz-mint-15)] p-4 text-sm text-kwikz-navy">
                <p className="font-bold">{room.currentRound.explanation}</p>
                {transitionLeft !== null && (
                  <p className="text-xs font-extrabold uppercase">
                    {formatMessage(t.duel.nextTransition, { seconds: transitionLeft })}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* FINAL RESULT */}
        {(room.status === "completed" || room.status === "abandoned" || room.status === "expired") && (
          <div className="rounded-2xl bg-kwikz-white p-8 text-center text-kwikz-navy shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold uppercase">
              {room.status === "abandoned"
                ? t.duel.abandonedTitle
                : room.isDraw
                ? t.duel.drawTitle
                : room.winnerUserId === user.id
                ? t.duel.winnerTitle
                : t.duel.loserTitle}
            </h2>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => sendPatch({ action: "rematch" })}
                className="inline-flex items-center gap-2 rounded-xl bg-kwikz-mint px-6 py-3 text-sm font-extrabold text-kwikz-navy shadow hover:bg-[var(--kwikz-mint-hover)]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {t.duel.rematchCta}
              </button>
              <Link
                href="/leaderboards"
                className="rounded-xl border border-[var(--kwikz-navy-20)] px-5 py-3 text-sm font-bold text-kwikz-navy"
              >
                {t.nav.leaderboards}
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
