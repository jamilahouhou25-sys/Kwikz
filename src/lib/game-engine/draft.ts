import type { FormationDefinition, FormationSlot, PlayerCardItem } from "./types";

export const DRAFT_FORMATIONS_OFFERED = 5;
export const DRAFT_OPTIONS_PER_SLOT = 5;
export const DRAFT_STAR_RATING_THRESHOLD = 85;
/** Group-level probability for special Star/Legend pack (within 30%–40% spec range) */
export const DRAFT_SPECIAL_ROLL_PROBABILITY = 0.35;

export function isStarOrLegendCard(card: PlayerCardItem): boolean {
  return card.isLegend || card.rating >= DRAFT_STAR_RATING_THRESHOLD;
}

export function isCardCompatibleWithSlot(
  card: PlayerCardItem,
  slot: FormationSlot
): boolean {
  if (!card.isDraftEligible) return false;
  return card.compatiblePositions.some((pos) =>
    slot.compatiblePositions.includes(pos)
  );
}

/**
 * Draws 5 distinct formations at random from available active formations.
 */
export function drawFiveFormations(
  formations: FormationDefinition[],
  rng: () => number = Math.random
): FormationDefinition[] {
  if (formations.length < DRAFT_FORMATIONS_OFFERED) {
    throw new Error(
      `Need at least ${DRAFT_FORMATIONS_OFFERED} formations, found ${formations.length}`
    );
  }
  return [...formations]
    .sort(() => rng() - 0.5)
    .slice(0, DRAFT_FORMATIONS_OFFERED);
}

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
 * Generates an offer of 5 distinct compatible cards for a slot:
 * - Applies 35% special probability at the GROUP level (never per card).
 * - Special group => EXACTLY 1 star/legend + 4 ordinary cards (<85, non-legend).
 * - Standard group => EXACTLY 5 ordinary cards (<85, non-legend).
 */
export function generateSlotOffer(
  slot: FormationSlot,
  allCards: PlayerCardItem[],
  excludedPlayerIds: Set<string>,
  rng: () => number = Math.random
): { cardIds: string[]; specialRollTriggered: boolean } {
  const eligible = allCards.filter(
    (card) =>
      !excludedPlayerIds.has(card.playerId) && isCardCompatibleWithSlot(card, slot)
  );

  const specials = shuffleWithRng(eligible.filter(isStarOrLegendCard), rng);
  const ordinaries = shuffleWithRng(
    eligible.filter((c) => !isStarOrLegendCard(c)),
    rng
  );

  let wantSpecial = rng() < DRAFT_SPECIAL_ROLL_PROBABILITY;
  if (wantSpecial && specials.length === 0) {
    wantSpecial = false;
  }

  if (wantSpecial) {
    if (ordinaries.length < 4) {
      throw new Error(
        `Insufficient ordinary cards for slot ${slot.slotCode} (${ordinaries.length} available)`
      );
    }
    const chosen = shuffleWithRng([specials[0]!, ...ordinaries.slice(0, 4)], rng);
    return {
      cardIds: chosen.map((c) => c.cardId),
      specialRollTriggered: true,
    };
  }

  if (ordinaries.length < DRAFT_OPTIONS_PER_SLOT) {
    throw new Error(
      `Insufficient ordinary cards for standard draw on slot ${slot.slotCode} (${ordinaries.length} available)`
    );
  }

  return {
    cardIds: ordinaries.slice(0, DRAFT_OPTIONS_PER_SLOT).map((c) => c.cardId),
    specialRollTriggered: false,
  };
}

/**
 * Preserves previously drawn offers for an open slot when reopening/reloading,
 * replacing ONLY any card whose player was locked in another slot with an eligible
 * card of the same category (special vs ordinary) so the group roll outcome stays intact.
 */
export function reconcileSlotOffer(
  existingCardIds: string[],
  specialRollTriggered: boolean,
  slot: FormationSlot,
  allCards: PlayerCardItem[],
  lockedPlayerIds: Set<string>,
  rng: () => number = Math.random
): string[] {
  const byCardId = new Map(allCards.map((c) => [c.cardId, c]));
  const kept: PlayerCardItem[] = [];
  const usedPlayerIds = new Set<string>(lockedPlayerIds);

  for (const cid of existingCardIds) {
    const card = byCardId.get(cid);
    if (
      card &&
      !usedPlayerIds.has(card.playerId) &&
      isCardCompatibleWithSlot(card, slot)
    ) {
      kept.push(card);
      usedPlayerIds.add(card.playerId);
    }
  }

  if (kept.length === DRAFT_OPTIONS_PER_SLOT) {
    return kept.map((c) => c.cardId);
  }

  const eligiblePool = shuffleWithRng(
    allCards.filter(
      (c) => !usedPlayerIds.has(c.playerId) && isCardCompatibleWithSlot(c, slot)
    ),
    rng
  );

  const hasSpecialAlready = kept.some(isStarOrLegendCard);
  const result = [...kept];

  if (specialRollTriggered && !hasSpecialAlready) {
    const replacementSpecial = eligiblePool.find(isStarOrLegendCard);
    if (replacementSpecial) {
      result.push(replacementSpecial);
      usedPlayerIds.add(replacementSpecial.playerId);
    }
  }

  for (const candidate of eligiblePool) {
    if (result.length >= DRAFT_OPTIONS_PER_SLOT) break;
    if (usedPlayerIds.has(candidate.playerId)) continue;
    if (!isStarOrLegendCard(candidate)) {
      result.push(candidate);
      usedPlayerIds.add(candidate.playerId);
    }
  }

  if (result.length < DRAFT_OPTIONS_PER_SLOT) {
    throw new Error(`Unable to reconcile 5 valid cards for slot ${slot.slotCode}`);
  }

  return result.map((c) => c.cardId);
}

/**
 * Exact arithmetic mean of the 11 ratings (captain has equal weight = 1).
 * Keeps full floating precision for tie-breaking and formats to 1 decimal place for display.
 */
export function computeTeamRating(ratings: number[]): {
  exactAverage: number;
  displayOneDecimal: number;
} {
  if (ratings.length !== 11) {
    throw new Error(`Expected 11 ratings, received ${ratings.length}`);
  }
  const sum = ratings.reduce((acc, r) => acc + r, 0);
  const exactAverage = sum / 11;
  const displayOneDecimal = Math.round(exactAverage * 10) / 10;
  return { exactAverage, displayOneDecimal };
}

export function formatTeamRating(exactAverage: number, locale: "fr" | "en" | "ar"): string {
  const formatted = new Intl.NumberFormat(
    locale === "ar" ? "ar-EG" : locale === "fr" ? "fr-FR" : "en-US",
    {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }
  ).format(Math.round(exactAverage * 10) / 10);
  return formatted;
}

/**
 * Validates mathematically that for EVERY formation and ANY pick order,
 * each slot can still receive at least 5 ordinary cards AND >= 1 star/legend card
 * even if all overlapping slots in that formation have already consumed cards.
 */
export function validateDraftPoolCapacity(
  formations: FormationDefinition[],
  cards: PlayerCardItem[]
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const draftCards = cards.filter((c) => c.isDraftEligible);

  for (const formation of formations) {
    if (formation.slots.length !== 11) {
      errors.push(`Formation ${formation.code} has ${formation.slots.length} slots (expected 11).`);
      continue;
    }

    for (const targetSlot of formation.slots) {
      // Worst-case overlap: count how many OTHER slots share at least one compatible position
      const overlappingOtherSlots = formation.slots.filter(
        (other) =>
          other.slotIndex !== targetSlot.slotIndex &&
          other.compatiblePositions.some((p) => targetSlot.compatiblePositions.includes(p))
      ).length;

      const compatibleCards = draftCards.filter((c) =>
        isCardCompatibleWithSlot(c, targetSlot)
      );
      const uniquePlayerOrdinary = new Set(
        compatibleCards.filter((c) => !isStarOrLegendCard(c)).map((c) => c.playerId)
      ).size;
      const uniquePlayerSpecial = new Set(
        compatibleCards.filter(isStarOrLegendCard).map((c) => c.playerId)
      ).size;

      const minOrdinaryRequired = overlappingOtherSlots + DRAFT_OPTIONS_PER_SLOT;
      const minSpecialRequired = overlappingOtherSlots + 1;

      if (uniquePlayerOrdinary < minOrdinaryRequired) {
        errors.push(
          `Formation ${formation.code} slot ${targetSlot.slotCode}: only ${uniquePlayerOrdinary} ordinary players (need >= ${minOrdinaryRequired} for worst-case overlap).`
        );
      }
      if (uniquePlayerSpecial < minSpecialRequired) {
        errors.push(
          `Formation ${formation.code} slot ${targetSlot.slotCode}: only ${uniquePlayerSpecial} star/legend players (need >= ${minSpecialRequired} for worst-case overlap).`
        );
      }
    }
  }

  return { ok: errors.length === 0, errors };
}
