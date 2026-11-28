import { ar } from "./dictionaries/ar";
import { en } from "./dictionaries/en";
import { fr, type TranslationDict } from "./dictionaries/fr";
import type { Locale } from "./types";

const DICTIONARIES: Record<Locale, TranslationDict> = {
  fr,
  en,
  ar,
};

export function getDictionary(locale: Locale): TranslationDict {
  return DICTIONARIES[locale] ?? fr;
}

export function formatMessage(
  template: string,
  vars: Record<string, string | number>
): string {
  return Object.entries(vars).reduce(
    (acc, [key, value]) => acc.replaceAll(`{${key}}`, String(value)),
    template
  );
}
