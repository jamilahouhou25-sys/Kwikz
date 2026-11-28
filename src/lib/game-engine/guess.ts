import { matchesPlayerAliases } from "./normalize";
import type { GuessSubmode, PlayerCardItem } from "./types";

export const GUESS_ROUNDS_COUNT = 5;
export const GUESS_MAX_ATTEMPTS = 3;

/**
 * Official Kwikz scoring for "Devine le joueur":
 * - 1st attempt correct: 3 points
 * - 2nd attempt correct: 2 points
 * - 3rd attempt correct: 1 point
 * - Failed after 3 attempts: 0 points
 */
export function pointsForAttempt(attemptNumber: 1 | 2 | 3): number {
  if (attemptNumber === 1) return 3;
  if (attemptNumber === 2) return 2;
  return 1;
}

export function getPhotoStageForAttempts(
  attemptsUsed: number,
  isResolved: boolean
): "heavy" | "medium" | "light" | "clear" {
  if (isResolved) return "clear";
  if (attemptsUsed <= 0) return "heavy";
  if (attemptsUsed === 1) return "medium";
  return "light";
}

/**
 * Computes progressive revealed letter hint for Photo Mystère:
 * - 0 errors: []
 * - 1 error: first letter (non-space)
 * - 2 errors: first + second non-space letter
 */
export function getRevealedLetters(canonicalName: string, attemptsUsed: number): string[] {
  const chars = Array.from(canonicalName.replace(/\s+/g, ""));
  if (attemptsUsed <= 0 || chars.length === 0) return [];
  if (attemptsUsed === 1) return [chars[0] ?? ""].filter(Boolean);
  return [chars[0] ?? "", chars[1] ?? ""].filter(Boolean);
}

/**
 * Picks 5 distinct footballers for a Guess game, mixing current & legends
 * and sorting ascending by difficulty so challenge escalates over 5 rounds.
 */
export function selectGuessPlayers(
  pool: PlayerCardItem[],
  submode: GuessSubmode,
  rng: () => number = Math.random
): PlayerCardItem[] {
  const eligible = pool.filter((item) => {
    if (submode === "photo") return item.isMysteryEligible;
    if (submode === "clubs") return item.clubHistory.length >= 2;
    return item.clues.length === 3;
  });

  if (eligible.length < GUESS_ROUNDS_COUNT) {
    throw new Error(`Insufficient eligible players for guess submode "${submode}"`);
  }

  // Group into easy (1-2), medium (3), hard (4-5) while ensuring mix of current & legends
  const shuffled = [...eligible].sort(() => rng() - 0.5);
  const picked: PlayerCardItem[] = [];
  const usedIds = new Set<string>();

  const targetDifficulties = [1, 2, 3, 4, 5];
  for (const targetDiff of targetDifficulties) {
    const candidate =
      shuffled.find(
        (p) => !usedIds.has(p.playerId) && Math.abs(p.guessDifficulty - targetDiff) <= 0
      ) ??
      shuffled.find(
        (p) => !usedIds.has(p.playerId) && Math.abs(p.guessDifficulty - targetDiff) <= 1
      ) ??
      shuffled.find((p) => !usedIds.has(p.playerId));

    if (candidate) {
      picked.push(candidate);
      usedIds.add(candidate.playerId);
    }
  }

  // Ensure ascending difficulty order across rounds 1..5
  return picked.sort((a, b) => a.guessDifficulty - b.guessDifficulty);
}

/**
 * Generates 4 distinct player choices for submode B (Club Career Path):
 * 1 correct player + 3 distractors preferring same position/difficulty.
 */
export function generateClubOptions(
  target: PlayerCardItem,
  pool: PlayerCardItem[],
  rng: () => number = Math.random
): string[] {
  const distractors = pool
    .filter((p) => p.playerId !== target.playerId)
    .sort((a, b) => {
      const aSamePos = a.primaryPosition === target.primaryPosition ? 0 : 1;
      const bSamePos = b.primaryPosition === target.primaryPosition ? 0 : 1;
      if (aSamePos !== bSamePos) return aSamePos - bSamePos;
      return rng() - 0.5;
    })
    .slice(0, 3);

  const ids = [target.playerId, ...distractors.map((d) => d.playerId)];
  return ids.sort(() => rng() - 0.5);
}

export function evaluateFreeTextGuess(
  guess: string,
  aliases: string[],
  attemptsUsedBefore: number
): {
  isCorrect: boolean;
  attemptsUsedAfter: number;
  isRoundFinished: boolean;
  pointsEarned: number;
} {
  const isCorrect = matchesPlayerAliases(guess, aliases);
  const attemptsUsedAfter = attemptsUsedBefore + 1;
  if (isCorrect) {
    const attemptNum = Math.min(3, Math.max(1, attemptsUsedAfter)) as 1 | 2 | 3;
    return {
      isCorrect: true,
      attemptsUsedAfter,
      isRoundFinished: true,
      pointsEarned: pointsForAttempt(attemptNum),
    };
  }
  const isRoundFinished = attemptsUsedAfter >= GUESS_MAX_ATTEMPTS;
  return {
    isCorrect: false,
    attemptsUsedAfter,
    isRoundFinished,
    pointsEarned: 0,
  };
}
