export type Locale = "fr" | "en" | "ar";

export const SUPPORTED_LOCALES: readonly Locale[] = ["fr", "en", "ar"] as const;

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  return value === "fr" || value === "en" || value === "ar";
}

export function getDirection(locale: Locale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

export interface LocalizedText {
  fr: string;
  en: string;
  ar: string;
}

export function pickLocalized(text: LocalizedText, locale: Locale): string {
  return text[locale];
}
