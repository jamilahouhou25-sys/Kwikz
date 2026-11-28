import type {
  GuessSubmode,
  LeagueFilter,
  QuizLength,
  QuizThemeFilter,
} from "@/lib/game-engine/types";
import type { Locale } from "@/i18n/types";

const GUEST_STORAGE_KEY = "kwikz_guest_v1";

export interface GuestGuessRoundState {
  playerId: string;
  attemptsUsed: number;
  pointsEarned: number;
  status: "active" | "correct" | "incorrect";
  triedPlayerIds: string[];
  triedTexts: string[];
  optionPlayerIds?: string[]; // 4 options for clubs submode
}

export interface GuestActiveGuess {
  submode: GuessSubmode;
  rounds: GuestGuessRoundState[];
  currentIndex: number;
  updatedAt: string;
}

export interface GuestDraftSlotState {
  slotIndex: number;
  offeredCardIds: string[];
  specialRollTriggered: boolean;
  chosenCardId: string | null;
}

export interface GuestActiveDraft {
  offeredFormationIds: string[];
  chosenFormationId: string | null;
  slots: Record<number, GuestDraftSlotState>;
  captainSlotIndex: number | null;
  completed: boolean;
  updatedAt: string;
}

export interface GuestQuizRoundState {
  questionId: string;
  optionOrder: string[];
  selectedOptionId: string | null;
  status: "pending" | "active" | "correct" | "incorrect" | "expired";
  expiresAtMs: number | null;
}

export interface GuestActiveQuiz {
  leagueFilter: LeagueFilter;
  themeFilter: QuizThemeFilter;
  length: QuizLength;
  rounds: GuestQuizRoundState[];
  currentIndex: number;
  completed: boolean;
  updatedAt: string;
}

export interface GuestSavedDraftXI {
  formationId: string;
  formationCode: string;
  exactRating: number;
  captainSlotIndex: number;
  picks: Array<{ slotIndex: number; cardId: string }>;
  dateIso: string;
}

export interface GuestHistoryItem {
  id: string;
  mode: "guess" | "draft" | "quiz";
  submode?: string;
  scoreDisplay: string;
  numericScore: number;
  maxScore: number;
  metaLabel: string;
  dateIso: string;
}

export interface GuestStoreState {
  version: 1;
  locale: Locale;
  reducedMotion: boolean;
  bestGuess: Partial<Record<GuessSubmode, number>>;
  bestQuiz: Record<
    string,
    {
      score: number;
      total: number;
      leagueFilter: LeagueFilter;
      themeFilter: QuizThemeFilter;
      dateIso: string;
    }
  >;
  bestDraft: GuestSavedDraftXI | null;
  activeGuess: Partial<Record<GuessSubmode, GuestActiveGuess>>;
  activeDraft: GuestActiveDraft | null;
  activeQuiz: GuestActiveQuiz | null;
  history: GuestHistoryItem[];
}

export function createDefaultGuestStore(): GuestStoreState {
  return {
    version: 1,
    locale: "fr",
    reducedMotion: false,
    bestGuess: {},
    bestQuiz: {},
    bestDraft: null,
    activeGuess: {},
    activeDraft: null,
    activeQuiz: null,
    history: [],
  };
}

export function loadGuestStore(): GuestStoreState {
  if (typeof window === "undefined") {
    return createDefaultGuestStore();
  }
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return createDefaultGuestStore();
    const parsed = JSON.parse(raw) as Partial<GuestStoreState>;
    if (parsed.version !== 1) return createDefaultGuestStore();
    return {
      ...createDefaultGuestStore(),
      ...parsed,
      bestGuess: parsed.bestGuess ?? {},
      bestQuiz: parsed.bestQuiz ?? {},
      activeGuess: parsed.activeGuess ?? {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 40) : [],
    };
  } catch {
    return createDefaultGuestStore();
  }
}

export function saveGuestStore(state: GuestStoreState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function updateGuestStore(
  updater: (prev: GuestStoreState) => GuestStoreState
): GuestStoreState {
  const next = updater(loadGuestStore());
  saveGuestStore(next);
  return next;
}
