import type { LocalizedText } from "@/i18n/types";

export type GameMode = "guess" | "draft" | "quiz" | "duel";
export type GuessSubmode = "clues" | "clubs" | "photo";
export type LeagueId =
  | "ligue-1"
  | "premier-league"
  | "la-liga"
  | "serie-a"
  | "bundesliga";
export type LeagueFilter = LeagueId | "all";
export type QuizTheme = "recent" | "history";
export type QuizThemeFilter = QuizTheme | "mixed";
export type QuizLength = 5 | 10 | 20;

export type PositionCode =
  | "GK"
  | "LB"
  | "CB"
  | "RB"
  | "CDM"
  | "CM"
  | "CAM"
  | "LW"
  | "RW"
  | "ST";

export interface MediaAssetPublic {
  id: string;
  slug: string;
  publicPath: string;
  sourceUrl: string;
  author: string;
  licenseCode: string;
  attributionText: string;
}

export interface ClubCatalogItem {
  id: string;
  slug: string;
  name: LocalizedText;
  leagueId: LeagueId | null;
  country: string;
  periodLabel: string;
  crestPath: string;
  crestAttribution: string;
  crestSourceUrl: string;
  crestLicense: string;
}

export interface ClubSpell {
  clubName: LocalizedText;
  periodLabel: string;
  spellType: "permanent" | "loan" | "youth" | "transfer";
}

export interface PlayerCardItem {
  cardId: string;
  playerId: string;
  slug: string;
  name: LocalizedText;
  nationality: LocalizedText;
  isLegend: boolean;
  guessDifficulty: number;
  primaryPosition: PositionCode;
  compatiblePositions: PositionCode[];
  clubId: string;
  clubName: LocalizedText;
  crestPath: string;
  crestAttribution: string;
  photoPath: string;
  opaqueMysteryHash: string;
  photoBlurHeavyPath: string;
  photoBlurMediumPath: string;
  photoBlurLightPath: string;
  photoClearMysteryPath: string;
  photoAttribution: string;
  photoSourceUrl: string;
  photoLicense: string;
  seasonLabel: string;
  rating: number;
  ratingSource: string;
  ratingMethod: "official_reference" | "documented_estimate";
  ratingNotes: string;
  isMysteryEligible: boolean;
  isDraftEligible: boolean;
  aliases: string[];
  clues: [LocalizedText, LocalizedText, LocalizedText];
  clubHistory: ClubSpell[];
}

export interface FormationSlot {
  slotIndex: number;
  slotCode: PositionCode;
  label: LocalizedText;
  xPercent: number;
  yPercent: number;
  compatiblePositions: PositionCode[];
}

export interface FormationDefinition {
  id: string;
  code: string;
  name: LocalizedText;
  slots: FormationSlot[];
}

export interface QuizOptionItem {
  id: string;
  order: number;
  text: LocalizedText;
  isCorrect: boolean;
}

export interface QuizQuestionItem {
  id: string;
  slug?: string;
  leagueId: LeagueId;
  theme: QuizTheme;
  difficulty: number;
  sourceRef: string;
  prompt: LocalizedText;
  explanation: LocalizedText;
  options: [QuizOptionItem, QuizOptionItem, QuizOptionItem, QuizOptionItem];
}
