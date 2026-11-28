import mediaManifest from "../src/lib/data/media-manifest.json";
import { CLUB_CATALOG, FORMATIONS, PLAYER_CATALOG, QUIZ_QUESTIONS } from "../src/lib/data/catalog";
import { validateDraftPoolCapacity } from "../src/lib/game-engine/draft";
import { validateQuizPoolCapacity } from "../src/lib/game-engine/quiz";
import { GUESS_ROUNDS_COUNT } from "../src/lib/game-engine/guess";

async function main() {
  console.log("=== Kwikz Catalog Validation ===");
  console.log(`Clubs verified: ${CLUB_CATALOG.length}`);
  console.log(`Players verified & playable: ${PLAYER_CATALOG.length}`);
  console.log(`Formations: ${FORMATIONS.length}`);
  console.log(`Quiz questions: ${QUIZ_QUESTIONS.length}`);

  // 1. Audit suspicious Wikimedia file titles
  const playersMeta = mediaManifest.players as Record<
    string,
    { licenseCode: string; fileTitle: string; photoPath: string }
  >;
  const suspicious: string[] = [];
  for (const [slug, info] of Object.entries(playersMeta)) {
    const low = info.fileTitle.toLowerCase();
    if (
      low.includes("flag") ||
      low.includes("shirt") ||
      low.includes("jersey") ||
      low.includes("kit") ||
      low.includes("signature") ||
      low.includes("logo") ||
      low.includes("stadium") ||
      info.licenseCode.toLowerCase().includes("fair")
    ) {
      suspicious.push(`${slug}: ${info.fileTitle} [${info.licenseCode}]`);
    }
  }
  console.log("Suspicious player media titles:", suspicious);

  // 2. Guess submode sufficiency
  const mysteryCount = PLAYER_CATALOG.filter((p) => p.isMysteryEligible).length;
  const clubsCount = PLAYER_CATALOG.filter((p) => p.clubHistory.length >= 2).length;
  const cluesCount = PLAYER_CATALOG.filter((p) => p.clues.length === 3).length;
  console.log(
    `Guess pools => Clues: ${cluesCount}, Clubs: ${clubsCount}, Mystery Photo: ${mysteryCount} (min ${GUESS_ROUNDS_COUNT})`
  );

  // 3. Draft worst-case combinatorial capacity across all formations
  const draftCheck = validateDraftPoolCapacity(FORMATIONS, PLAYER_CATALOG);
  console.log("Draft capacity check:", draftCheck.ok ? "PASS" : "FAIL");
  if (!draftCheck.ok) {
    console.error("Draft capacity errors:", draftCheck.errors);
  }

  // 4. Quiz pool capacity (>= 20 per league x theme + 3 locales)
  const quizCheck = validateQuizPoolCapacity(QUIZ_QUESTIONS);
  console.log("Quiz capacity check:", quizCheck.ok ? "PASS" : "FAIL");
  console.log("Quiz counts by league:theme:", quizCheck.counts);
  if (!quizCheck.ok) {
    console.error("Quiz errors:", quizCheck.errors);
  }

  if (
    !draftCheck.ok ||
    !quizCheck.ok ||
    mysteryCount < GUESS_ROUNDS_COUNT ||
    clubsCount < GUESS_ROUNDS_COUNT ||
    cluesCount < GUESS_ROUNDS_COUNT ||
    suspicious.length > 0
  ) {
    process.exit(1);
  }
}

main();
