import { z } from "zod";
import { isValidUsername, normalizeUsername } from "@/lib/game-engine/normalize";

export const localeSchema = z.enum(["fr", "en", "ar"]);
export const guessSubmodeSchema = z.enum(["clues", "clubs", "photo"]);
export const leagueFilterSchema = z.enum([
  "all",
  "ligue-1",
  "premier-league",
  "la-liga",
  "serie-a",
  "bundesliga",
]);
export const leagueIdSchema = z.enum([
  "ligue-1",
  "premier-league",
  "la-liga",
  "serie-a",
  "bundesliga",
]);
export const quizThemeFilterSchema = z.enum(["recent", "history", "mixed"]);
export const quizLengthSchema = z.union([z.literal(5), z.literal(10), z.literal(20)]);

export const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(24)
  .refine((val) => isValidUsername(val), {
    message: "Invalid username format (3-24 chars: a-z, 0-9, -, _)",
  })
  .transform((val) => ({
    display: val,
    normalized: normalizeUsername(val),
  }));

export const signUpSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
  username: usernameSchema,
  locale: localeSchema.default("fr"),
});

export const signInSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export const profileUpdateSchema = z.object({
  username: usernameSchema.optional(),
  avatarId: z
    .enum([
      "shield-mint",
      "ball-navy",
      "bolt-mint",
      "trophy-white",
      "pitch-tactical",
      "captain-armband",
    ])
    .optional(),
  preferredLocale: localeSchema.optional(),
  reducedMotionPref: z.boolean().optional(),
  publicDraftOptIn: z.boolean().optional(),
});

export const createGuessSessionSchema = z.object({
  submode: guessSubmodeSchema,
  idempotencyKey: z.string().min(8).max(128),
});

export const submitGuessAttemptSchema = z.object({
  sessionId: z.string().uuid(),
  sessionVersion: z.number().int().positive(),
  idempotencyKey: z.string().min(8).max(128),
  guessText: z.string().max(120).optional(),
  selectedPlayerId: z.string().uuid().optional(),
});

export const createDraftSessionSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
});

export const selectFormationSchema = z.object({
  sessionId: z.string().uuid(),
  sessionVersion: z.number().int().positive(),
  formationId: z.string().min(2).max(40),
  idempotencyKey: z.string().min(8).max(128),
});

export const requestDraftSlotSchema = z.object({
  sessionId: z.string().uuid(),
  slotIndex: z.number().int().min(1).max(11),
});

export const lockDraftSlotSchema = z.object({
  sessionId: z.string().uuid(),
  sessionVersion: z.number().int().positive(),
  slotIndex: z.number().int().min(1).max(11),
  cardId: z.string().uuid(),
  idempotencyKey: z.string().min(8).max(128),
});

export const selectCaptainSchema = z.object({
  sessionId: z.string().uuid(),
  sessionVersion: z.number().int().positive(),
  slotIndex: z.number().int().min(1).max(11),
  idempotencyKey: z.string().min(8).max(128),
});

export const createQuizSessionSchema = z.object({
  leagueFilter: leagueFilterSchema,
  themeFilter: quizThemeFilterSchema,
  length: quizLengthSchema,
  idempotencyKey: z.string().min(8).max(128),
});

export const submitQuizAnswerSchema = z.object({
  sessionId: z.string().uuid(),
  sessionVersion: z.number().int().positive(),
  roundIndex: z.number().int().min(0).max(19),
  optionId: z.string().uuid().nullable(),
  idempotencyKey: z.string().min(8).max(128),
});

export const advanceRoundSchema = z.object({
  sessionId: z.string().uuid(),
  sessionVersion: z.number().int().positive(),
  idempotencyKey: z.string().min(8).max(128),
});

export const createDuelRoomSchema = z.object({
  leagueFilter: leagueFilterSchema,
  themeFilter: quizThemeFilterSchema,
  questionCount: quizLengthSchema,
});

export const joinDuelRoomSchema = z.object({
  inviteCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6,8}$/),
});

export const duelAnswerSchema = z.object({
  roomId: z.string().uuid(),
  roundIndex: z.number().int().min(0).max(19),
  optionId: z.string().uuid(),
});
