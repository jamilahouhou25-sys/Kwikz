/**
 * Normalizes player guesses across French, English and Arabic inputs:
 * - Lowercase & trim
 * - Strip Latin diacritics (NFKD + combining marks) and common ligatures/letters (ø->o, ł->l, ß->ss)
 * - Strip Arabic harakat/tashkeel & tatweel
 * - Normalize Arabic Alef variants (أ/إ/آ/ٱ -> ا), Teh Marbuta (ة -> ه), Alef Maksura (ى -> ي)
 * - Replace punctuation (-, ', ., ’) with spaces and collapse repeated spaces
 */
export function normalizeGuessInput(raw: string): string {
  if (!raw) return "";
  let s = raw.trim().toLowerCase();

  // Common European characters that do not decompose via NFKD
  s = s
    .replaceAll("ø", "o")
    .replaceAll("ł", "l")
    .replaceAll("đ", "d")
    .replaceAll("ß", "ss")
    .replaceAll("æ", "ae")
    .replaceAll("œ", "oe");

  // Decompose Latin accents & strip combining marks
  s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

  // Normalize Arabic diacritics, tatweel, and equivalent letter forms
  s = s
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي");

  // Punctuation to spaces, collapse whitespace
  s = s
    .replace(/['’`\-._,/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return s;
}

/**
 * Validates and normalizes a public username:
 * 3..24 characters, ASCII letters/digits/hyphen/underscore, starts & ends with alphanumeric.
 */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 3 || trimmed.length > 24) return false;
  return /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,22}[a-zA-Z0-9]$/.test(trimmed);
}

export function isGuessInputEmpty(raw: string): boolean {
  return normalizeGuessInput(raw).length === 0;
}

export function matchesPlayerAliases(rawGuess: string, normalizedAliases: string[]): boolean {
  const normalized = normalizeGuessInput(rawGuess);
  if (!normalized) return false;
  return normalizedAliases.some((alias) => normalizeGuessInput(alias) === normalized);
}
