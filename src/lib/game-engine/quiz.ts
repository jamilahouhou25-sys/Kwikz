import type {
  LeagueFilter,
  LeagueId,
  QuizLength,
  QuizQuestionItem,
  QuizThemeFilter,
} from "./types";

export const QUIZ_DURATION_SECONDS = 30;
export const ALL_LEAGUES: readonly LeagueId[] = [
  "ligue-1",
  "premier-league",
  "la-liga",
  "serie-a",
  "bundesliga",
] as const;

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j]!;
    arr[j] = tmp!;
  }
  return arr;
}

/**
 * Selects distinct quiz questions matching filters:
 * - When leagueFilter === "all", GUARANTEES every one of the 5 leagues appears
 *   at least once (even for 5-question quizzes!).
 * - Orders selected questions in ascending difficulty so challenge escalates.
 */
export function selectQuizQuestions(
  pool: QuizQuestionItem[],
  leagueFilter: LeagueFilter,
  themeFilter: QuizThemeFilter,
  length: QuizLength,
  rng: () => number = Math.random
): QuizQuestionItem[] {
  const matching = pool.filter((q) => {
    const leagueMatch = leagueFilter === "all" || q.leagueId === leagueFilter;
    const themeMatch = themeFilter === "mixed" || q.theme === themeFilter;
    return leagueMatch && themeMatch;
  });

  if (matching.length < length) {
    throw new Error(
      `Insufficient quiz questions for (${leagueFilter}, ${themeFilter}, ${length}): found ${matching.length}`
    );
  }

  const chosen: QuizQuestionItem[] = [];
  const usedIds = new Set<string>();

  if (leagueFilter === "all") {
    // Guarantee at least 1 question from each of the 5 leagues (shuffled league order)
    const leaguesOrder = shuffleWithRng([...ALL_LEAGUES], rng);
    const perLeagueTarget = Math.max(1, Math.floor(length / ALL_LEAGUES.length));

    for (const league of leaguesOrder) {
      const candidates = shuffleWithRng(
        matching.filter((q) => q.leagueId === league && !usedIds.has(q.id)),
        rng
      );
      if (candidates.length === 0) {
        throw new Error(`Missing questions for league ${league} under theme ${themeFilter}`);
      }
      for (const q of candidates.slice(0, perLeagueTarget)) {
        chosen.push(q);
        usedIds.add(q.id);
      }
    }
  }

  const remainingNeeded = length - chosen.length;
  if (remainingNeeded > 0) {
    const rest = shuffleWithRng(
      matching.filter((q) => !usedIds.has(q.id)),
      rng
    ).slice(0, remainingNeeded);
    chosen.push(...rest);
  }

  // Sort ascending by difficulty (1 -> 5) with randomized tie-breaker already applied
  return chosen.sort((a, b) => a.difficulty - b.difficulty);
}

export function isQuizQuestionExpired(
  expiresAtMs: number,
  nowMs: number = Date.now(),
  toleranceMs: number = 350
): boolean {
  return nowMs > expiresAtMs + toleranceMs;
}

export function getRemainingSeconds(expiresAtMs: number, nowMs: number = Date.now()): number {
  return Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000));
}

/**
 * Validates that there are at least 20 distinct published questions
 * for EVERY (league x baseTheme) combination (5 x 2 = 200+ minimum).
 */
export function validateQuizPoolCapacity(questions: QuizQuestionItem[]): {
  ok: boolean;
  counts: Record<string, number>;
  errors: string[];
} {
  const counts: Record<string, number> = {};
  const errors: string[] = [];
  const baseThemes = ["recent", "history"] as const;

  for (const league of ALL_LEAGUES) {
    for (const theme of baseThemes) {
      const matching = questions.filter(
        (q) => q.leagueId === league && q.theme === theme
      );
      const key = `${league}:${theme}`;
      counts[key] = matching.length;
      if (matching.length < 20) {
        errors.push(`Quiz pool ${key} has ${matching.length} questions (minimum 20 required).`);
      }

      // Check 4 options & 1 correct & 3 locales non-empty
      for (const q of matching) {
        if (q.options.length !== 4) {
          errors.push(`Question ${q.id} does not have 4 options.`);
        }
        const correctCount = q.options.filter((o) => o.isCorrect).length;
        if (correctCount !== 1) {
          errors.push(`Question ${q.id} has ${correctCount} correct options (expected 1).`);
        }
        if (
          !q.prompt.fr.trim() ||
          !q.prompt.en.trim() ||
          !q.prompt.ar.trim() ||
          !q.explanation.fr.trim() ||
          !q.explanation.en.trim() ||
          !q.explanation.ar.trim()
        ) {
          errors.push(`Question ${q.id} has missing FR/EN/AR prompt or explanation.`);
        }
      }
    }
  }

  return { ok: errors.length === 0, counts, errors };
}
