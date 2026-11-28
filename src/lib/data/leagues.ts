import type { LocalizedText } from "@/i18n/types";
import type { LeagueId } from "@/lib/game-engine/types";

export interface LeagueInfo {
  id: LeagueId;
  country: LocalizedText;
  name: LocalizedText;
}

export const LEAGUES: LeagueInfo[] = [
  {
    id: "ligue-1",
    country: { fr: "France", en: "France", ar: "فرنسا" },
    name: { fr: "Ligue 1", en: "Ligue 1", ar: "الدوري الفرنسي" },
  },
  {
    id: "premier-league",
    country: { fr: "Angleterre", en: "England", ar: "إنجلترا" },
    name: { fr: "Premier League", en: "Premier League", ar: "الدوري الإنجليزي الممتاز" },
  },
  {
    id: "la-liga",
    country: { fr: "Espagne", en: "Spain", ar: "إسبانيا" },
    name: { fr: "La Liga", en: "La Liga", ar: "الدوري الإسباني" },
  },
  {
    id: "serie-a",
    country: { fr: "Italie", en: "Italy", ar: "إيطاليا" },
    name: { fr: "Serie A", en: "Serie A", ar: "الدوري الإيطالي" },
  },
  {
    id: "bundesliga",
    country: { fr: "Allemagne", en: "Germany", ar: "ألمانيا" },
    name: { fr: "Bundesliga", en: "Bundesliga", ar: "الدوري الألماني" },
  },
];
