"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Camera,
  ChevronRight,
  Clock,
  HelpCircle,
  Layers,
  Play,
  RotateCcw,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { useKwikz } from "@/components/providers/KwikzContext";
import type { GuessSubmode } from "@/lib/game-engine/types";
import { loadGuestStore, type GuestStoreState } from "@/lib/guest-storage";

interface CloudActiveSummary {
  guess?: Partial<Record<GuessSubmode, string>>;
  draft?: string | null;
  quiz?: string | null;
}

export function HomeModesSection() {
  const { t, user } = useKwikz();
  const [guestStore, setGuestStore] = useState<GuestStoreState | null>(null);
  const [cloudActive, setCloudActive] = useState<CloudActiveSummary>({});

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
    if (!user) return;
    fetch("/api/games/active", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { active?: CloudActiveSummary } | null) => {
        if (data?.active) setCloudActive(data.active);
      })
      .catch(() => {});
  }, [user]);

  const activeCloud = user ? cloudActive : {};

  const hasSavedGuess = (submode: GuessSubmode): boolean =>
    Boolean(activeCloud.guess?.[submode] || guestStore?.activeGuess?.[submode]);

  const hasSavedDraft = Boolean(
    activeCloud.draft || (guestStore?.activeDraft && !guestStore.activeDraft.completed)
  );
  const hasSavedQuiz = Boolean(
    activeCloud.quiz || (guestStore?.activeQuiz && !guestStore.activeQuiz.completed)
  );

  const guessSubmodes: Array<{
    key: GuessSubmode;
    title: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      key: "clues",
      title: t.home.guess.cluesTitle,
      desc: t.home.guess.cluesDesc,
      icon: <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      key: "clubs",
      title: t.home.guess.clubsTitle,
      desc: t.home.guess.clubsDesc,
      icon: <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
    {
      key: "photo",
      title: t.home.guess.photoTitle,
      desc: t.home.guess.photoDesc,
      icon: <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />,
    },
  ];

  return (
    <section
      id="modes"
      aria-labelledby="modes-heading"
      className="kwikz-stadium-bg relative overflow-hidden py-10 text-kwikz-white sm:py-14"
    >
      {/* Subtle night-stadium pitch line watermark */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 640"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]"
        preserveAspectRatio="xMidYMid slice"
      >
        <rect
          x="40"
          y="40"
          width="1120"
          height="560"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
        <line x1="600" y1="40" x2="600" y2="600" stroke="#FFFFFF" strokeWidth="2" />
        <circle cx="600" cy="320" r="88" fill="none" stroke="#FFFFFF" strokeWidth="2" />
        <circle cx="600" cy="320" r="4" fill="#FFFFFF" />
        <rect
          x="40"
          y="165"
          width="150"
          height="310"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
        <rect
          x="1010"
          y="165"
          width="150"
          height="310"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
      </svg>

      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1
              id="modes-heading"
              className="font-display text-3xl font-extrabold tracking-tight text-kwikz-white sm:text-4xl"
            >
              {t.home.modesTitle}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--kwikz-white-80)] sm:text-base">
              {t.home.modesSubtitle}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/records"
              className="kwikz-interactive inline-flex items-center gap-2 rounded-xl border border-[var(--kwikz-white-24)] bg-[var(--kwikz-white-07)] px-4 py-2 text-sm font-semibold text-kwikz-white hover:bg-[var(--kwikz-white-14)]"
            >
              <Award className="h-4 w-4 text-kwikz-mint" aria-hidden="true" />
              <span>{t.nav.records}</span>
            </Link>
            <Link
              href="/leaderboards"
              className="kwikz-interactive inline-flex items-center gap-2 rounded-xl border border-[var(--kwikz-white-24)] bg-[var(--kwikz-white-07)] px-4 py-2 text-sm font-semibold text-kwikz-white hover:bg-[var(--kwikz-white-14)]"
            >
              <Trophy className="h-4 w-4 text-kwikz-mint" aria-hidden="true" />
              <span>{t.nav.leaderboards}</span>
            </Link>
          </div>
        </div>

        {/* Three primary solo modes */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* 1. Devine le joueur + 3 submodes */}
          <article className="kwikz-card-deal flex flex-col justify-between rounded-2xl border border-[var(--kwikz-white-14)] bg-kwikz-white p-6 text-kwikz-navy shadow-lg">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--kwikz-navy-06)] px-2.5 py-1 text-xs font-bold text-kwikz-navy">
                  01
                </span>
                <span className="text-xs font-semibold text-[var(--kwikz-navy-65)]">
                  5 × 3 pts
                </span>
              </div>
              <h2 className="mt-3 font-display text-2xl font-extrabold text-kwikz-navy">
                {t.home.guess.title}
              </h2>
              <p className="mt-1 text-xs font-semibold text-[var(--kwikz-navy-65)]">
                {t.home.guess.subtitle}
              </p>

              <div className="mt-4 space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--kwikz-navy-65)]">
                  {t.home.guess.chooseSubmode}
                </p>
                {guessSubmodes.map((sub) => {
                  const saved = hasSavedGuess(sub.key);
                  return (
                    <div
                      key={sub.key}
                      className="rounded-xl border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5 text-kwikz-navy">{sub.icon}</span>
                          <div>
                            <div className="text-sm font-bold text-kwikz-navy">
                              {sub.title}
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--kwikz-navy-80)]">
                              {sub.desc}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {saved && (
                          <Link
                            href={`/play/guess/${sub.key}?resume=1`}
                            className="kwikz-interactive inline-flex items-center gap-1.5 rounded-lg bg-kwikz-mint px-3 py-1.5 text-xs font-extrabold text-kwikz-navy hover:bg-kwikz-mint-hover"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.home.resumeButton}</span>
                          </Link>
                        )}
                        <Link
                          href={`/play/guess/${sub.key}${saved ? "?fresh=1" : ""}`}
                          className={`kwikz-interactive inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                            saved
                              ? "border border-[var(--kwikz-navy-20)] bg-kwikz-white text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
                              : "bg-kwikz-mint text-kwikz-navy hover:bg-kwikz-mint-hover"
                          }`}
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {saved ? t.home.startNewButton : t.nav.play}
                          </span>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </article>

          {/* 2. Draft du onze idéal */}
          <article className="kwikz-card-deal flex flex-col justify-between rounded-2xl border border-[var(--kwikz-white-14)] bg-kwikz-white p-6 text-kwikz-navy shadow-lg">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--kwikz-navy-06)] px-2.5 py-1 text-xs font-bold text-kwikz-navy">
                  02
                </span>
                <span className="text-xs font-semibold text-[var(--kwikz-navy-65)]">
                  XI • /99
                </span>
              </div>
              <h2 className="mt-3 font-display text-2xl font-extrabold text-kwikz-navy">
                {t.home.draft.title}
              </h2>
              <p className="mt-1 text-xs font-semibold text-[var(--kwikz-navy-65)]">
                {t.home.draft.subtitle}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[var(--kwikz-navy-80)]">
                {t.home.draft.desc}
              </p>

              {/* Mini tactical preview card */}
              <div
                aria-hidden="true"
                className="mt-5 rounded-xl bg-kwikz-navy p-4 text-kwikz-white"
              >
                <div className="flex items-center justify-between text-xs font-bold text-[var(--kwikz-white-80)]">
                  <span>4-3-3 • 4-4-2 • 3-5-2</span>
                  <span className="rounded bg-kwikz-mint px-2 py-0.5 text-kwikz-navy">
                    35% Star
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
                  <div className="rounded-lg border border-[var(--kwikz-white-24)] py-2">
                    LW
                  </div>
                  <div className="rounded-lg border border-kwikz-mint bg-[var(--kwikz-mint-12)] py-2 text-kwikz-mint">
                    ST ★
                  </div>
                  <div className="rounded-lg border border-[var(--kwikz-white-24)] py-2">
                    RW
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2">
              {hasSavedDraft && (
                <Link
                  href="/play/draft?resume=1"
                  className="kwikz-interactive inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-kwikz-mint px-4 py-2.5 text-sm font-extrabold text-kwikz-navy hover:bg-kwikz-mint-hover"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>{t.home.resumeButton}</span>
                </Link>
              )}
              <Link
                href={`/play/draft${hasSavedDraft ? "?fresh=1" : ""}`}
                data-testid="start-draft-link"
                className={`kwikz-interactive inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold ${
                  hasSavedDraft
                    ? "border border-[var(--kwikz-navy-20)] bg-kwikz-white text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
                    : "bg-kwikz-mint text-kwikz-navy hover:bg-kwikz-mint-hover"
                }`}
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>{hasSavedDraft ? t.home.startNewButton : t.nav.play}</span>
              </Link>
            </div>
          </article>

          {/* 3. Quiz des cinq grands championnats */}
          <article className="kwikz-card-deal flex flex-col justify-between rounded-2xl border border-[var(--kwikz-white-14)] bg-kwikz-white p-6 text-kwikz-navy shadow-lg">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--kwikz-navy-06)] px-2.5 py-1 text-xs font-bold text-kwikz-navy">
                  03
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--kwikz-navy-65)]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" /> 30s
                </span>
              </div>
              <h2 className="mt-3 font-display text-2xl font-extrabold text-kwikz-navy">
                {t.home.quiz.title}
              </h2>
              <p className="mt-1 text-xs font-semibold text-[var(--kwikz-navy-65)]">
                {t.home.quiz.subtitle}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[var(--kwikz-navy-80)]">
                {t.home.quiz.desc}
              </p>

              <div className="mt-5 flex flex-wrap gap-1.5">
                {["Ligue 1", "Premier League", "La Liga", "Serie A", "Bundesliga"].map(
                  (lg) => (
                    <span
                      key={lg}
                      className="rounded-lg border border-[var(--kwikz-navy-12)] bg-[var(--kwikz-navy-06)] px-2.5 py-1 text-xs font-bold text-kwikz-navy"
                    >
                      {lg}
                    </span>
                  )
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2">
              {hasSavedQuiz && (
                <Link
                  href="/play/quiz?resume=1"
                  className="kwikz-interactive inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-kwikz-mint px-4 py-2.5 text-sm font-extrabold text-kwikz-navy hover:bg-kwikz-mint-hover"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>{t.home.resumeButton}</span>
                </Link>
              )}
              <Link
                href={`/play/quiz${hasSavedQuiz ? "?fresh=1" : ""}`}
                data-testid="start-quiz-link"
                className={`kwikz-interactive inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-extrabold ${
                  hasSavedQuiz
                    ? "border border-[var(--kwikz-navy-20)] bg-kwikz-white text-kwikz-navy hover:bg-[var(--kwikz-navy-06)]"
                    : "bg-kwikz-mint text-kwikz-navy hover:bg-kwikz-mint-hover"
                }`}
              >
                <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                <span>{hasSavedQuiz ? t.home.startNewButton : t.nav.play}</span>
              </Link>
            </div>
          </article>
        </div>

        {/* Secondary Multiplayer Access: Online Quiz Duel */}
        <div className="mt-8 rounded-2xl border border-[var(--kwikz-white-24)] bg-[var(--kwikz-white-07)] p-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-kwikz-white px-3 py-1 text-xs font-extrabold text-kwikz-navy">
                <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                {t.home.duelBanner.badge}
              </span>
              <h2 className="mt-2 font-display text-2xl font-extrabold text-kwikz-white">
                {t.home.duelBanner.title}
              </h2>
              <p className="mt-1 text-sm text-[var(--kwikz-white-80)]">
                {t.home.duelBanner.desc}
              </p>
            </div>
            <Link
              href="/duel"
              className="kwikz-interactive inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border-2 border-kwikz-mint bg-kwikz-navy px-5 py-2.5 text-sm font-bold text-kwikz-white hover:bg-[var(--kwikz-navy-surface)]"
            >
              <Swords className="h-4 w-4 text-kwikz-mint" aria-hidden="true" />
              <span>{t.home.duelBanner.cta}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
