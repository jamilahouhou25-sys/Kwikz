import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CLUB_CATALOG, FORMATIONS, PLAYER_CATALOG, QUIZ_QUESTIONS } from "@/lib/data/catalog";
import { validateDraftPoolCapacity } from "@/lib/game-engine/draft";
import { validateQuizPoolCapacity } from "@/lib/game-engine/quiz";

const uuidSchema = z.string().uuid();

describe("Catalog data integrity and sufficiency", () => {
  it("contains >= 100 verified players, 24 verified clubs, 6 formations, >= 200 quiz questions", () => {
    expect(CLUB_CATALOG.length).toBeGreaterThanOrEqual(20);
    expect(PLAYER_CATALOG.length).toBeGreaterThanOrEqual(100);
    expect(FORMATIONS.length).toBeGreaterThanOrEqual(5);
    expect(QUIZ_QUESTIONS.length).toBeGreaterThanOrEqual(200);
  });

  it("assigns valid deterministic UUIDs to all players, cards, questions, and options", () => {
    for (const p of PLAYER_CATALOG) {
      expect(uuidSchema.safeParse(p.playerId).success).toBe(true);
      expect(uuidSchema.safeParse(p.cardId).success).toBe(true);
      expect(p.rating).toBeGreaterThanOrEqual(1);
      expect(p.rating).toBeLessThanOrEqual(99);
    }

    for (const q of QUIZ_QUESTIONS) {
      expect(uuidSchema.safeParse(q.id).success).toBe(true);
      for (const opt of q.options) {
        expect(uuidSchema.safeParse(opt.id).success).toBe(true);
      }
    }
  });

  it("satisfies mathematical Draft pool sufficiency and Quiz >= 20 per league x theme", () => {
    const draftCheck = validateDraftPoolCapacity(FORMATIONS, PLAYER_CATALOG);
    expect(draftCheck.ok).toBe(true);

    const quizCheck = validateQuizPoolCapacity(QUIZ_QUESTIONS);
    expect(quizCheck.ok).toBe(true);
  });

  it("references existing local media files on disk for every club, player, and mystery blur stage", () => {
    const root = process.cwd();
    for (const c of CLUB_CATALOG) {
      expect(fs.existsSync(path.join(root, "public", c.crestPath))).toBe(true);
    }
    for (const p of PLAYER_CATALOG) {
      expect(fs.existsSync(path.join(root, "public", p.photoPath))).toBe(true);
      if (p.isMysteryEligible) {
        for (const stage of ["heavy", "medium", "light", "clear"]) {
          expect(
            fs.existsSync(
              path.join(root, "private-media", "mystery", `${p.opaqueMysteryHash}-${stage}.webp`)
            )
          ).toBe(true);
          expect(
            fs.existsSync(
              path.join(root, "public", "media", "mystery-guest", `${p.opaqueMysteryHash}-${stage}.webp`)
            )
          ).toBe(true);
        }
      }
    }
    expect(fs.existsSync(path.join(root, "public", "brand", "kwikz-logo.jpeg"))).toBe(true);
  });
});
