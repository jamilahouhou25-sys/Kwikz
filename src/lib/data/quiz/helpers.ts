import type { LocalizedText } from "@/i18n/types";
import type { LeagueId, QuizQuestionItem, QuizTheme } from "@/lib/game-engine/types";
import { deterministicUuid } from "@/lib/utils/uuid";

export interface RawQuizSeed {
  id: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  sourceRef: string;
  prompt: LocalizedText;
  explanation: LocalizedText;
  options: [LocalizedText, LocalizedText, LocalizedText, LocalizedText];
  correctIndex: 0 | 1 | 2 | 3;
}

export function expandQuizSeeds(
  leagueId: LeagueId,
  theme: QuizTheme,
  seeds: RawQuizSeed[]
): QuizQuestionItem[] {
  return seeds.map((s) => ({
    id: deterministicUuid("quiz-q", s.id),
    slug: s.id,
    leagueId,
    theme,
    difficulty: s.difficulty,
    sourceRef: s.sourceRef,
    prompt: s.prompt,
    explanation: s.explanation,
    options: [
      {
        id: deterministicUuid("quiz-o", `${s.id}-o1`),
        order: 1,
        text: s.options[0],
        isCorrect: s.correctIndex === 0,
      },
      {
        id: deterministicUuid("quiz-o", `${s.id}-o2`),
        order: 2,
        text: s.options[1],
        isCorrect: s.correctIndex === 1,
      },
      {
        id: deterministicUuid("quiz-o", `${s.id}-o3`),
        order: 3,
        text: s.options[2],
        isCorrect: s.correctIndex === 2,
      },
      {
        id: deterministicUuid("quiz-o", `${s.id}-o4`),
        order: 4,
        text: s.options[3],
        isCorrect: s.correctIndex === 3,
      },
    ],
  }));
}
