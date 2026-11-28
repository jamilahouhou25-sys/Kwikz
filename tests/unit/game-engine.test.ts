import { describe, expect, it } from "vitest";
import {
  evaluateFreeTextGuess,
  generateClubOptions,
  getPhotoStageForAttempts,
  getRevealedLetters,
  pointsForAttempt,
  selectGuessPlayers,
} from "@/lib/game-engine/guess";
import {
  computeTeamRating,
  drawFiveFormations,
  generateSlotOffer,
  reconcileSlotOffer,
  validateDraftPoolCapacity,
} from "@/lib/game-engine/draft";
import {
  isGuessInputEmpty,
  isValidUsername,
  matchesPlayerAliases,
  normalizeGuessInput,
} from "@/lib/game-engine/normalize";
import {
  ALL_LEAGUES,
  getRemainingSeconds,
  isQuizQuestionExpired,
  selectQuizQuestions,
} from "@/lib/game-engine/quiz";
import { FORMATIONS } from "@/lib/data/formations";
import type { PlayerCardItem, QuizQuestionItem } from "@/lib/game-engine/types";

function makePlayer(
  idx: number,
  pos: PlayerCardItem["primaryPosition"],
  rating: number,
  isLegend = false
): PlayerCardItem {
  const name = `Player ${idx}`;
  return {
    cardId: `00000000-0000-4000-8000-${String(idx).padStart(12, "0")}`,
    playerId: `10000000-0000-4000-8000-${String(idx).padStart(12, "0")}`,
    slug: `player-${idx}`,
    name: { fr: name, en: name, ar: `لاعب ${idx}` },
    nationality: { fr: "France", en: "France", ar: "فرنسا" },
    isLegend,
    guessDifficulty: ((idx - 1) % 5) + 1,
    primaryPosition: pos,
    compatiblePositions: [pos],
    clubId: "club-1",
    clubName: { fr: "Club Test", en: "Test Club", ar: "نادي" },
    crestPath: "/media/crests/test.svg",
    crestAttribution: "Test CC0",
    photoPath: `/media/players/p-${idx}.webp`,
    opaqueMysteryHash: `hash-${idx}`,
    photoBlurHeavyPath: `/media/players/p-${idx}-h.webp`,
    photoBlurMediumPath: `/media/players/p-${idx}-m.webp`,
    photoBlurLightPath: `/media/players/p-${idx}-l.webp`,
    photoClearMysteryPath: `/media/players/p-${idx}-c.webp`,
    photoAttribution: "Test CC-BY",
    photoSourceUrl: "https://commons.wikimedia.org",
    photoLicense: "CC-BY-4.0",
    seasonLabel: "2024-25",
    rating,
    ratingSource: "Kwikz Test Reference",
    ratingMethod: "official_reference",
    ratingNotes: "Test note",
    isMysteryEligible: true,
    isDraftEligible: true,
    aliases: [name, `لاعب ${idx}`],
    clues: [
      { fr: "Indice 1", en: "Clue 1", ar: "تلميح 1" },
      { fr: "Indice 2", en: "Clue 2", ar: "تلميح 2" },
      { fr: "Indice 3", en: "Clue 3", ar: "تلميح 3" },
    ],
    clubHistory: [
      {
        clubName: { fr: "Club A", en: "Club A", ar: "نادي أ" },
        periodLabel: "2018-2021",
        spellType: "permanent",
      },
      {
        clubName: { fr: "Club B", en: "Club B", ar: "نادي ب" },
        periodLabel: "2021-2025",
        spellType: "permanent",
      },
    ],
  };
}

describe("normalizeGuessInput & Arabic / Latin tolerance", () => {
  it("normalizes accents, uppercase, punctuation, and extra spaces", () => {
    expect(normalizeGuessInput("  Kylian   MBAPPÉ-Lottin  ")).toBe("kylian mbappe lottin");
    expect(normalizeGuessInput("Martin Ødegaard")).toBe("martin odegaard");
    expect(isGuessInputEmpty("   \t  ")).toBe(true);
    expect(
      matchesPlayerAliases("zinedine zidane", ["Zinédine Zidane", "زين الدين زيدان"])
    ).toBe(true);
  });

  it("normalizes Arabic alef, teh marbuta, and tashkeel", () => {
    expect(normalizeGuessInput("أَشْرَف حَكِيمِي")).toBe("اشرف حكيمي");
    expect(
      matchesPlayerAliases("إبراهيم دياز", ["ابراهيم دياز"])
    ).toBe(true);
    expect(isValidUsername("kwikz_pro-9")).toBe(true);
    expect(isValidUsername("ab")).toBe(false);
    expect(isValidUsername("bad user!")).toBe(false);
  });
});

describe("Guess the Player engine", () => {
  it("enforces 3/2/1/0 scoring and 3 max attempts", () => {
    expect(pointsForAttempt(1)).toBe(3);
    expect(pointsForAttempt(2)).toBe(2);
    expect(pointsForAttempt(3)).toBe(1);

    const miss1 = evaluateFreeTextGuess("Wrong", ["Karim Benzema"], 0);
    expect(miss1).toEqual({
      isCorrect: false,
      attemptsUsedAfter: 1,
      isRoundFinished: false,
      pointsEarned: 0,
    });

    const hit2 = evaluateFreeTextGuess("Karim Benzema", ["Karim Benzema"], 1);
    expect(hit2).toEqual({
      isCorrect: true,
      attemptsUsedAfter: 2,
      isRoundFinished: true,
      pointsEarned: 2,
    });

    const miss3 = evaluateFreeTextGuess("Nope", ["Karim Benzema"], 2);
    expect(miss3).toEqual({
      isCorrect: false,
      attemptsUsedAfter: 3,
      isRoundFinished: true,
      pointsEarned: 0,
    });
  });

  it("reveals blur stage and 1st / 2nd letter progressively", () => {
    expect(getPhotoStageForAttempts(0, false)).toBe("heavy");
    expect(getPhotoStageForAttempts(1, false)).toBe("medium");
    expect(getPhotoStageForAttempts(2, false)).toBe("light");
    expect(getPhotoStageForAttempts(2, true)).toBe("clear");

    expect(getRevealedLetters("Luka Modric", 0)).toEqual([]);
    expect(getRevealedLetters("Luka Modric", 1)).toEqual(["L"]);
    expect(getRevealedLetters("Luka Modric", 2)).toEqual(["L", "u"]);
  });

  it("selects 5 distinct players in ascending difficulty and 4 club choices", () => {
    const pool = Array.from({ length: 15 }, (_, i) => makePlayer(i + 1, "ST", 80));
    const selected = selectGuessPlayers(pool, "clubs");
    expect(selected).toHaveLength(5);
    expect(new Set(selected.map((p) => p.playerId)).size).toBe(5);
    for (let i = 1; i < selected.length; i++) {
      expect(selected[i]!.guessDifficulty).toBeGreaterThanOrEqual(
        selected[i - 1]!.guessDifficulty
      );
    }
    const opts = generateClubOptions(selected[0]!, pool);
    expect(opts).toHaveLength(4);
    expect(new Set(opts).size).toBe(4);
    expect(opts).toContain(selected[0]!.playerId);
  });
});

describe("Dream XI Draft engine", () => {
  it("draws 5 distinct formations", () => {
    const drawn = drawFiveFormations(FORMATIONS);
    expect(drawn).toHaveLength(5);
    expect(new Set(drawn.map((f) => f.id)).size).toBe(5);
  });

  it("applies special star/legend rule at the group level", () => {
    const cards: PlayerCardItem[] = [
      ...Array.from({ length: 8 }, (_, i) => makePlayer(i + 1, "ST", 78, false)),
      makePlayer(9, "ST", 89, false), // star >= 85
      makePlayer(10, "ST", 82, true), // legend < 85 (still eligible!)
    ];
    const slot = FORMATIONS[0]!.slots.find((s) => s.slotCode === "ST")!;

    // Force special roll (< 0.35)
    const specialOffer = generateSlotOffer(slot, cards, new Set(), () => 0.1);
    expect(specialOffer.specialRollTriggered).toBe(true);
    expect(specialOffer.cardIds).toHaveLength(5);
    const specialCards = specialOffer.cardIds.map((id) =>
      cards.find((c) => c.cardId === id)!
    );
    const specialCount = specialCards.filter((c) => c.isLegend || c.rating >= 85).length;
    expect(specialCount).toBe(1);

    // Force ordinary roll (>= 0.35)
    const stdOffer = generateSlotOffer(slot, cards, new Set(), () => 0.9);
    expect(stdOffer.specialRollTriggered).toBe(false);
    expect(stdOffer.cardIds).toHaveLength(5);
    const stdCards = stdOffer.cardIds.map((id) => cards.find((c) => c.cardId === id)!);
    expect(stdCards.every((c) => !c.isLegend && c.rating < 85)).toBe(true);

    // Reconcile when 1 ordinary player becomes locked elsewhere
    const locked = new Set([stdCards[0]!.playerId]);
    const reconciled = reconcileSlotOffer(
      stdOffer.cardIds,
      false,
      slot,
      cards,
      locked,
      () => 0.5
    );
    expect(reconciled).toHaveLength(5);
    expect(reconciled).not.toContain(stdCards[0]!.cardId);
    expect(reconciled.slice(0, 4).every((id) => stdOffer.cardIds.includes(id)) || reconciled.filter((id) => stdOffer.cardIds.includes(id)).length === 4).toBe(true);
  });

  it("computes arithmetic mean with equal weight for captain", () => {
    const res = computeTeamRating([80, 82, 84, 85, 86, 87, 88, 89, 90, 91, 92]);
    expect(res.exactAverage).toBeCloseTo(954 / 11, 5);
    expect(res.displayOneDecimal).toBe(86.7);
  });

  it("validates worst-case pool capacity across formations", () => {
    const emptyCheck = validateDraftPoolCapacity(FORMATIONS, []);
    expect(emptyCheck.ok).toBe(false);
  });
});

describe("Top 5 Leagues Quiz engine", () => {
  it("guarantees all 5 leagues appear in a 5-question mixed-league quiz", () => {
    const pool: QuizQuestionItem[] = ALL_LEAGUES.flatMap((league, li) =>
      Array.from({ length: 10 }, (_, qi) => ({
        id: `${league}-${qi}`,
        leagueId: league,
        theme: qi % 2 === 0 ? "recent" : "history",
        difficulty: (qi % 5) + 1,
        sourceRef: "Verified test",
        prompt: { fr: `Q ${li}-${qi}`, en: `Q ${li}-${qi}`, ar: `س ${li}-${qi}` },
        explanation: { fr: "Exp", en: "Exp", ar: "شرح" },
        options: [
          { id: "1", order: 1, text: { fr: "A", en: "A", ar: "أ" }, isCorrect: true },
          { id: "2", order: 2, text: { fr: "B", en: "B", ar: "ب" }, isCorrect: false },
          { id: "3", order: 3, text: { fr: "C", en: "C", ar: "ج" }, isCorrect: false },
          { id: "4", order: 4, text: { fr: "D", en: "D", ar: "د" }, isCorrect: false },
        ],
      }))
    );

    const selected = selectQuizQuestions(pool, "all", "mixed", 5);
    expect(selected).toHaveLength(5);
    expect(new Set(selected.map((q) => q.leagueId)).size).toBe(5);
    for (let i = 1; i < selected.length; i++) {
      expect(selected[i]!.difficulty).toBeGreaterThanOrEqual(selected[i - 1]!.difficulty);
    }
  });

  it("checks persistent server timer expiration accurately", () => {
    const expires = 100_000;
    expect(getRemainingSeconds(expires, 85_500)).toBe(15);
    expect(isQuizQuestionExpired(expires, 100_200)).toBe(false);
    expect(isQuizQuestionExpired(expires, 100_500)).toBe(true);
  });
});
