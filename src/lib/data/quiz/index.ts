import { BUNDESLIGA_QUESTIONS } from "./bundesliga";
import { LA_LIGA_QUESTIONS } from "./la-liga";
import { LIGUE1_QUESTIONS } from "./ligue1";
import { PREMIER_LEAGUE_QUESTIONS } from "./premier-league";
import { SERIE_A_QUESTIONS } from "./serie-a";
import type { QuizQuestionItem } from "@/lib/game-engine/types";

export const QUIZ_QUESTIONS: QuizQuestionItem[] = [
  ...LIGUE1_QUESTIONS,
  ...PREMIER_LEAGUE_QUESTIONS,
  ...LA_LIGA_QUESTIONS,
  ...SERIE_A_QUESTIONS,
  ...BUNDESLIGA_QUESTIONS,
];
