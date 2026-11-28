import type { Locale, LocalizedText } from "@/i18n/types";
import type { GuestActiveDraft } from "@/lib/guest-storage";
import {
  computeTeamRating,
  drawFiveFormations,
  generateSlotOffer,
  reconcileSlotOffer,
} from "@/lib/game-engine/draft";
import {
  evaluateFreeTextGuess,
  generateClubOptions,
  getPhotoStageForAttempts,
  getRevealedLetters,
  GUESS_MAX_ATTEMPTS,
  GUESS_ROUNDS_COUNT,
  pointsForAttempt,
  selectGuessPlayers,
} from "@/lib/game-engine/guess";
import { isGuessInputEmpty } from "@/lib/game-engine/normalize";
import {
  isQuizQuestionExpired,
  QUIZ_DURATION_SECONDS,
  selectQuizQuestions,
} from "@/lib/game-engine/quiz";
import type {
  GuessSubmode,
  LeagueFilter,
  PlayerCardItem,
  QuizLength,
  QuizThemeFilter,
} from "@/lib/game-engine/types";
import { signMysteryMediaToken } from "@/lib/security/media-token";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import {
  loadPublishedFormations,
  loadPublishedPlayerCards,
  loadPublishedQuizPool,
} from "./catalog-db";

type AdminDb = ReturnType<typeof createServiceRoleClient>;

function loc(text: LocalizedText, locale: Locale): string {
  return text[locale] ?? text.fr;
}

async function getIdempotentResponse<T>(
  db: AdminDb,
  sessionId: string,
  idempotencyKey: string
): Promise<T | null> {
  const { data } = await db
    .from("game_actions")
    .select("response_json")
    .eq("session_id", sessionId)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  return (data?.response_json as T | undefined) ?? null;
}

async function saveIdempotentAction(
  db: AdminDb,
  sessionId: string,
  userId: string,
  actionType: string,
  idempotencyKey: string,
  sequenceNum: number,
  responseJson: unknown
): Promise<void> {
  await db.from("game_actions").upsert(
    {
      session_id: sessionId,
      user_id: userId,
      action_type: actionType,
      idempotency_key: idempotencyKey,
      sequence_num: sequenceNum,
      response_json: responseJson,
    },
    { onConflict: "session_id,idempotency_key" }
  );
}

async function finalizeResultAndRecord(params: {
  db: AdminDb;
  sessionId: string;
  userId: string;
  mode: "guess" | "draft" | "quiz";
  submode?: string | null;
  leagueFilter?: string | null;
  themeFilter?: string | null;
  questionCount?: number | null;
  scoreNumeric: number;
  maxScore: number;
  startedAt: string;
  metadataJson: Record<string, unknown>;
  categoryKey: string;
}): Promise<void> {
  const {
    db,
    sessionId,
    userId,
    mode,
    submode = null,
    leagueFilter = null,
    themeFilter = null,
    questionCount = null,
    scoreNumeric,
    maxScore,
    startedAt,
    metadataJson,
    categoryKey,
  } = params;

  const durationSeconds = Math.max(
    0,
    Math.round((Date.now() - new Date(startedAt).getTime()) / 1000)
  );

  const { data: insertedResult } = await db
    .from("game_results")
    .upsert(
      {
        session_id: sessionId,
        user_id: userId,
        mode,
        submode,
        league_filter: leagueFilter,
        theme_filter: themeFilter,
        question_count: questionCount,
        score_numeric: scoreNumeric,
        max_score: maxScore,
        duration_seconds: durationSeconds,
        metadata_json: metadataJson,
      },
      { onConflict: "session_id" }
    )
    .select("id")
    .single();

  if (insertedResult) {
    const { data: existingRecord } = await db
      .from("personal_records")
      .select("id, best_score")
      .eq("user_id", userId)
      .eq("category_key", categoryKey)
      .maybeSingle();

    if (!existingRecord || scoreNumeric > Number(existingRecord.best_score)) {
      await db.from("personal_records").upsert(
        {
          user_id: userId,
          category_key: categoryKey,
          best_score: scoreNumeric,
          best_result_id: insertedResult.id,
        },
        { onConflict: "user_id,category_key" }
      );
    }

    const metric =
      mode === "guess"
        ? "completed_guess"
        : mode === "draft"
        ? "completed_draft"
        : "completed_quiz";
    await db.rpc("increment_analytics_daily", { p_metric: metric });
  }
}

// =====================================================================
// MODE 1 : DEVINE LE JOUEUR (GUESS)
// =====================================================================

interface PrivateGuessTarget {
  playerId: string;
  slug: string;
  name: LocalizedText;
  nationality: LocalizedText;
  isLegend: boolean;
  clubName: LocalizedText;
  photoPath: string;
  opaqueMysteryHash: string;
  aliases: string[];
  clues: [LocalizedText, LocalizedText, LocalizedText];
  clubHistory: PlayerCardItem["clubHistory"];
  clubOptions: Array<{ playerId: string; name: LocalizedText }>;
}

interface GuessRoundRow {
  id: string;
  round_index: number;
  private_target_json: PrivateGuessTarget;
  public_state_json: { triedPlayerIds?: string[]; triedTexts?: string[] };
  attempts_used: number;
  points_earned: number;
  status: "active" | "correct" | "incorrect";
}

function projectGuessView(
  session: {
    id: string;
    session_version: number;
    submode: string;
    current_index: number;
    score: number;
    status: string;
  },
  rounds: GuessRoundRow[],
  locale: Locale
) {
  const submode = session.submode as GuessSubmode;
  return {
    sessionId: session.id,
    sessionVersion: Number(session.session_version),
    submode,
    currentIndex: Number(session.current_index),
    totalScore: Number(session.score),
    completed: session.status === "completed",
    rounds: rounds.map((r) => {
      const target = r.private_target_json;
      const resolved = r.status !== "active";
      const attempts = Number(r.attempts_used);
      const cluesCount = resolved ? 3 : Math.min(3, attempts + 1);
      const cluesVisible =
        submode === "clues"
          ? target.clues.slice(0, cluesCount).map((c) => loc(c, locale))
          : [];

      const photoUrl =
        submode === "photo"
          ? `/api/media/mystery/${signMysteryMediaToken({
              sessionId: session.id,
              roundIndex: r.round_index,
              assetSlug: target.slug,
              stage: getPhotoStageForAttempts(attempts, resolved),
            })}`
          : null;

      const revealedLetters =
        submode === "photo"
          ? getRevealedLetters(loc(target.name, locale), resolved ? 0 : attempts)
          : [];

      return {
        roundIndex: r.round_index,
        attemptsUsed: attempts,
        pointsEarned: Number(r.points_earned),
        status: r.status,
        cluesVisible,
        clubHistory:
          submode === "clubs"
            ? target.clubHistory.map((h) => ({
                clubName: loc(h.clubName, locale),
                periodLabel: h.periodLabel,
              }))
            : [],
        clubOptions:
          submode === "clubs"
            ? target.clubOptions.map((o) => ({
                playerId: o.playerId,
                name: loc(o.name, locale),
              }))
            : [],
        triedPlayerIds: r.public_state_json?.triedPlayerIds ?? [],
        triedTexts: r.public_state_json?.triedTexts ?? [],
        photoUrl,
        revealedLetters,
        revealedPlayer: resolved
          ? {
              name: loc(target.name, locale),
              nationality: loc(target.nationality, locale),
              isLegend: Boolean(target.isLegend),
              photoPath: target.photoPath,
              clubName: loc(target.clubName, locale),
            }
          : null,
      };
    }),
  };
}

export async function startOrResumeGuessSession(params: {
  db: AdminDb;
  userId: string;
  submode: GuessSubmode;
  resume: boolean;
  forceFresh: boolean;
  locale: Locale;
  idempotencyKey: string;
}) {
  const { db, userId, submode, resume, forceFresh, locale, idempotencyKey } = params;

  if (resume && !forceFresh) {
    const { data: existing } = await db
      .from("game_sessions")
      .select("id, session_version, submode, current_index, score, status")
      .eq("user_id", userId)
      .eq("mode", "guess")
      .eq("submode", submode)
      .eq("status", "in_progress")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      const { data: rounds } = await db
        .from("game_rounds")
        .select("id, round_index, private_target_json, public_state_json, attempts_used, points_earned, status")
        .eq("session_id", existing.id)
        .order("round_index", { ascending: true });

      if (rounds && rounds.length === GUESS_ROUNDS_COUNT) {
        return {
          game: projectGuessView(existing, rounds as unknown as GuessRoundRow[], locale),
        };
      }
    }
  }

  // Deduplicate POST creation if the exact idempotencyKey already created a session for this user
  const { data: priorAction } = await db
    .from("game_actions")
    .select("response_json")
    .eq("user_id", userId)
    .eq("action_type", `guess:create:${submode}`)
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (priorAction?.response_json) {
    return priorAction.response_json as { game: ReturnType<typeof projectGuessView> };
  }

  if (forceFresh) {
    await db
      .from("game_sessions")
      .update({ status: "abandoned" })
      .eq("user_id", userId)
      .eq("mode", "guess")
      .eq("submode", submode)
      .eq("status", "in_progress");
  }

  const allCards = await loadPublishedPlayerCards(db);
  const picked = selectGuessPlayers(allCards, submode);
  const playerById = new Map(allCards.map((c) => [c.playerId, c]));

  const { data: createdSession, error: sErr } = await db
    .from("game_sessions")
    .insert({
      user_id: userId,
      mode: "guess",
      submode,
      status: "in_progress",
      config_json: { submode },
      current_index: 0,
      score: 0,
      session_version: 1,
    })
    .select("id, session_version, submode, current_index, score, status")
    .single();

  if (sErr || !createdSession) {
    throw new Error("Unable to create Guess session.");
  }

  const roundInserts = picked.map((player, idx) => {
    const optionIds = submode === "clubs" ? generateClubOptions(player, allCards) : [];
    const target: PrivateGuessTarget = {
      playerId: player.playerId,
      slug: player.slug,
      name: player.name,
      nationality: player.nationality,
      isLegend: player.isLegend,
      clubName: player.clubName,
      photoPath: player.photoPath,
      opaqueMysteryHash: player.opaqueMysteryHash,
      aliases: player.aliases,
      clues: player.clues,
      clubHistory: player.clubHistory,
      clubOptions: optionIds
        .map((id) => playerById.get(id))
        .filter((p): p is PlayerCardItem => Boolean(p))
        .map((p) => ({ playerId: p.playerId, name: p.name })),
    };

    return {
      session_id: createdSession.id,
      round_index: idx,
      private_target_json: target,
      public_state_json: { triedPlayerIds: [], triedTexts: [] },
      attempts_used: 0,
      points_earned: 0,
      status: "active",
      started_at: idx === 0 ? new Date().toISOString() : null,
    };
  });

  const { data: insertedRounds, error: rErr } = await db
    .from("game_rounds")
    .insert(roundInserts)
    .select("id, round_index, private_target_json, public_state_json, attempts_used, points_earned, status")
    .order("round_index", { ascending: true });

  if (rErr || !insertedRounds) {
    throw new Error("Unable to create Guess rounds.");
  }

  const response = {
    game: projectGuessView(
      createdSession,
      insertedRounds as unknown as GuessRoundRow[],
      locale
    ),
  };

  await saveIdempotentAction(
    db,
    createdSession.id,
    userId,
    `guess:create:${submode}`,
    idempotencyKey,
    1,
    response
  );

  return response;
}

export async function getGuessSessionView(params: {
  db: AdminDb;
  userId: string;
  sessionId: string;
  locale: Locale;
}) {
  const { db, userId, sessionId, locale } = params;
  const { data: session } = await db
    .from("game_sessions")
    .select("id, user_id, session_version, submode, current_index, score, status")
    .eq("id", sessionId)
    .eq("mode", "guess")
    .maybeSingle();

  if (!session || session.user_id !== userId) {
    return null;
  }

  const { data: rounds } = await db
    .from("game_rounds")
    .select("id, round_index, private_target_json, public_state_json, attempts_used, points_earned, status")
    .eq("session_id", session.id)
    .order("round_index", { ascending: true });

  if (!rounds) return null;
  return {
    game: projectGuessView(session, rounds as unknown as GuessRoundRow[], locale),
  };
}

export async function submitGuessAttemptServer(params: {
  db: AdminDb;
  userId: string;
  sessionId: string;
  sessionVersion: number;
  idempotencyKey: string;
  locale: Locale;
  guessText?: string;
  selectedPlayerId?: string;
}): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const {
    db,
    userId,
    sessionId,
    sessionVersion,
    idempotencyKey,
    locale,
    guessText,
    selectedPlayerId,
  } = params;

  const cached = await getIdempotentResponse(db, sessionId, idempotencyKey);
  if (cached) return { ok: true, data: cached };

  const { data: session } = await db
    .from("game_sessions")
    .select("id, user_id, mode, submode, status, session_version, current_index, score, started_at")
    .eq("id", sessionId)
    .eq("mode", "guess")
    .maybeSingle();

  if (!session || session.user_id !== userId) {
    return { ok: false, status: 404, error: "Session not found." };
  }
  if (session.status !== "in_progress") {
    return { ok: false, status: 409, error: "Session is already finished." };
  }
  if (Number(session.session_version) !== sessionVersion) {
    return { ok: false, status: 409, error: "Session state changed. Reload and try again." };
  }

  const { data: rounds } = await db
    .from("game_rounds")
    .select("id, round_index, private_target_json, public_state_json, attempts_used, points_earned, status")
    .eq("session_id", session.id)
    .order("round_index", { ascending: true });

  const typedRounds = (rounds ?? []) as unknown as GuessRoundRow[];
  const round = typedRounds[Number(session.current_index)];
  if (!round || round.status !== "active") {
    return { ok: false, status: 409, error: "Current round is already resolved." };
  }

  const submode = session.submode as GuessSubmode;
  const target = round.private_target_json;
  const triedPlayerIds = [...(round.public_state_json?.triedPlayerIds ?? [])];
  const triedTexts = [...(round.public_state_json?.triedTexts ?? [])];

  let nextAttempts = Number(round.attempts_used);
  let nextPoints = 0;
  let nextStatus: "active" | "correct" | "incorrect" = "active";

  if (submode === "clubs") {
    if (!selectedPlayerId || !target.clubOptions.some((o) => o.playerId === selectedPlayerId)) {
      return { ok: false, status: 400, error: "Invalid player choice." };
    }
    if (triedPlayerIds.includes(selectedPlayerId)) {
      return { ok: false, status: 400, error: "This option was already tried." };
    }
    triedPlayerIds.push(selectedPlayerId);
    nextAttempts += 1;
    const isCorrect = selectedPlayerId === target.playerId;
    if (isCorrect) {
      nextStatus = "correct";
      nextPoints = pointsForAttempt(Math.min(3, Math.max(1, nextAttempts)) as 1 | 2 | 3);
    } else if (nextAttempts >= GUESS_MAX_ATTEMPTS) {
      nextStatus = "incorrect";
    }
  } else {
    if (!guessText || isGuessInputEmpty(guessText)) {
      return { ok: false, status: 400, error: "Empty input does not count as an attempt." };
    }
    triedTexts.push(guessText.trim());
    const evalResult = evaluateFreeTextGuess(guessText, target.aliases, nextAttempts);
    nextAttempts = evalResult.attemptsUsedAfter;
    nextPoints = evalResult.pointsEarned;
    nextStatus = evalResult.isCorrect
      ? "correct"
      : evalResult.isRoundFinished
      ? "incorrect"
      : "active";
  }

  await db
    .from("game_rounds")
    .update({
      attempts_used: nextAttempts,
      points_earned: nextPoints,
      status: nextStatus,
      public_state_json: { triedPlayerIds, triedTexts },
      resolved_at: nextStatus === "active" ? null : new Date().toISOString(),
    })
    .eq("id", round.id);

  const updatedRounds = typedRounds.map((r) =>
    r.id === round.id
      ? {
          ...r,
          attempts_used: nextAttempts,
          points_earned: nextPoints,
          status: nextStatus,
          public_state_json: { triedPlayerIds, triedTexts },
        }
      : r
  );
  const newScore = updatedRounds.reduce((acc, r) => acc + Number(r.points_earned), 0);
  const nextVersion = sessionVersion + 1;

  const { data: bumpedSession, error: bumpErr } = await db
    .from("game_sessions")
    .update({
      score: newScore,
      session_version: nextVersion,
    })
    .eq("id", session.id)
    .eq("session_version", sessionVersion)
    .select("id, session_version, submode, current_index, score, status")
    .single();

  if (bumpErr || !bumpedSession) {
    return { ok: false, status: 409, error: "Concurrent update conflict." };
  }

  const responsePayload = {
    game: projectGuessView(bumpedSession, updatedRounds, locale),
  };

  await saveIdempotentAction(
    db,
    session.id,
    userId,
    "guess:submit",
    idempotencyKey,
    nextVersion,
    responsePayload
  );

  return { ok: true, data: responsePayload };
}

export async function advanceGuessRoundServer(params: {
  db: AdminDb;
  userId: string;
  sessionId: string;
  sessionVersion: number;
  idempotencyKey: string;
  locale: Locale;
}): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const { db, userId, sessionId, sessionVersion, idempotencyKey, locale } = params;

  const cached = await getIdempotentResponse(db, sessionId, idempotencyKey);
  if (cached) return { ok: true, data: cached };

  const { data: session } = await db
    .from("game_sessions")
    .select("id, user_id, submode, status, session_version, current_index, score, started_at")
    .eq("id", sessionId)
    .eq("mode", "guess")
    .maybeSingle();

  if (!session || session.user_id !== userId) {
    return { ok: false, status: 404, error: "Session not found." };
  }
  if (session.status !== "in_progress") {
    return { ok: false, status: 409, error: "Session already finalized." };
  }
  if (Number(session.session_version) !== sessionVersion) {
    return { ok: false, status: 409, error: "Session state changed." };
  }

  const { data: rounds } = await db
    .from("game_rounds")
    .select("id, round_index, private_target_json, public_state_json, attempts_used, points_earned, status")
    .eq("session_id", session.id)
    .order("round_index", { ascending: true });

  const typedRounds = (rounds ?? []) as unknown as GuessRoundRow[];
  const curIdx = Number(session.current_index);
  const currentRound = typedRounds[curIdx];
  if (!currentRound || currentRound.status === "active") {
    return { ok: false, status: 400, error: "Finish the current round before continuing." };
  }

  const nextVersion = sessionVersion + 1;
  const isFinal = curIdx + 1 >= GUESS_ROUNDS_COUNT;
  const totalScore = typedRounds.reduce((acc, r) => acc + Number(r.points_earned), 0);

  if (isFinal) {
    const { data: completedSession, error: cErr } = await db
      .from("game_sessions")
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
        score: totalScore,
        session_version: nextVersion,
      })
      .eq("id", session.id)
      .eq("session_version", sessionVersion)
      .select("id, session_version, submode, current_index, score, status")
      .single();

    if (cErr || !completedSession) {
      return { ok: false, status: 409, error: "Concurrent completion conflict." };
    }

    await finalizeResultAndRecord({
      db,
      sessionId: session.id,
      userId,
      mode: "guess",
      submode: session.submode,
      scoreNumeric: totalScore,
      maxScore: 15,
      startedAt: session.started_at,
      metadataJson: {
        submode: session.submode,
        rounds: typedRounds.map((r) => ({
          roundIndex: r.round_index,
          status: r.status,
          points: r.points_earned,
        })),
      },
      categoryKey: `guess:${session.submode}`,
    });

    const responsePayload = {
      game: projectGuessView(completedSession, typedRounds, locale),
    };
    await saveIdempotentAction(
      db,
      session.id,
      userId,
      "guess:finish",
      idempotencyKey,
      nextVersion,
      responsePayload
    );
    return { ok: true, data: responsePayload };
  }

  const nextIndex = curIdx + 1;
  await db
    .from("game_rounds")
    .update({ started_at: new Date().toISOString() })
    .eq("session_id", session.id)
    .eq("round_index", nextIndex);

  const { data: nextSession, error: nErr } = await db
    .from("game_sessions")
    .update({
      current_index: nextIndex,
      session_version: nextVersion,
    })
    .eq("id", session.id)
    .eq("session_version", sessionVersion)
    .select("id, session_version, submode, current_index, score, status")
    .single();

  if (nErr || !nextSession) {
    return { ok: false, status: 409, error: "Concurrent advance conflict." };
  }

  const responsePayload = {
    game: projectGuessView(nextSession, typedRounds, locale),
  };
  await saveIdempotentAction(
    db,
    session.id,
    userId,
    "guess:next",
    idempotencyKey,
    nextVersion,
    responsePayload
  );
  return { ok: true, data: responsePayload };
}

// =====================================================================
// MODE 2 : DRAFT DU ONZE IDÉAL
// =====================================================================

interface DraftSelectionRow {
  slot_index: number;
  slot_code: string;
  offered_card_ids: string[];
  special_roll_triggered: boolean;
  chosen_card_id: string | null;
  chosen_player_id: string | null;
  chosen_rating: number | null;
  is_captain: boolean;
}

function projectDraftView(
  session: {
    id: string;
    session_version: number;
    status: string;
    config_json: { offeredFormationIds?: string[] };
    snapshot_json: { chosenFormationId?: string | null; captainSlotIndex?: number | null };
    updated_at: string;
  },
  selections: DraftSelectionRow[]
): { sessionId: string; sessionVersion: number; draft: GuestActiveDraft } {
  const slots: GuestActiveDraft["slots"] = {};
  let captainSlotIndex = session.snapshot_json?.captainSlotIndex ?? null;

  for (const s of selections) {
    slots[s.slot_index] = {
      slotIndex: s.slot_index,
      offeredCardIds: s.offered_card_ids,
      specialRollTriggered: Boolean(s.special_roll_triggered),
      chosenCardId: s.chosen_card_id,
    };
    if (s.is_captain) {
      captainSlotIndex = s.slot_index;
    }
  }

  return {
    sessionId: session.id,
    sessionVersion: Number(session.session_version),
    draft: {
      offeredFormationIds: session.config_json?.offeredFormationIds ?? [],
      chosenFormationId: session.snapshot_json?.chosenFormationId ?? null,
      slots,
      captainSlotIndex,
      completed: session.status === "completed",
      updatedAt: session.updated_at,
    },
  };
}

export async function startOrResumeDraftSession(params: {
  db: AdminDb;
  userId: string;
  resume: boolean;
  forceFresh: boolean;
  idempotencyKey: string;
}) {
  const { db, userId, resume, forceFresh, idempotencyKey } = params;

  if (resume && !forceFresh) {
    const { data: existing } = await db
      .from("game_sessions")
      .select("id, session_version, status, config_json, snapshot_json, updated_at")
      .eq("user_id", userId)
      .eq("mode", "draft")
      .eq("status", "in_progress")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      const { data: selections } = await db
        .from("draft_selections")
        .select(
          "slot_index, slot_code, offered_card_ids, special_roll_triggered, chosen_card_id, chosen_player_id, chosen_rating, is_captain"
        )
        .eq("session_id", existing.id);

      return projectDraftView(
        existing as unknown as Parameters<typeof projectDraftView>[0],
        (selections ?? []) as unknown as DraftSelectionRow[]
      );
    }
  }

  const { data: prior } = await db
    .from("game_actions")
    .select("response_json")
    .eq("user_id", userId)
    .eq("action_type", "draft:create")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (prior?.response_json) {
    return prior.response_json as ReturnType<typeof projectDraftView>;
  }

  if (forceFresh) {
    await db
      .from("game_sessions")
      .update({ status: "abandoned" })
      .eq("user_id", userId)
      .eq("mode", "draft")
      .eq("status", "in_progress");
  }

  const formations = await loadPublishedFormations(db);
  const offered = drawFiveFormations(formations);

  const { data: created, error } = await db
    .from("game_sessions")
    .insert({
      user_id: userId,
      mode: "draft",
      status: "in_progress",
      config_json: { offeredFormationIds: offered.map((f) => f.id) },
      snapshot_json: { chosenFormationId: null, captainSlotIndex: null },
      current_index: 0,
      score: 0,
      session_version: 1,
    })
    .select("id, session_version, status, config_json, snapshot_json, updated_at")
    .single();

  if (error || !created) {
    throw new Error("Unable to create Draft session.");
  }

  const payload = projectDraftView(
    created as unknown as Parameters<typeof projectDraftView>[0],
    []
  );
  await saveIdempotentAction(db, created.id, userId, "draft:create", idempotencyKey, 1, payload);
  return payload;
}

export async function handleDraftMutationServer(params: {
  db: AdminDb;
  userId: string;
  sessionId: string;
  sessionVersion: number;
  idempotencyKey: string;
  action: "select_formation" | "open_slot" | "lock_slot" | "set_captain";
  formationId?: string;
  slotIndex?: number;
  cardId?: string;
}): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const {
    db,
    userId,
    sessionId,
    sessionVersion,
    idempotencyKey,
    action,
    formationId,
    slotIndex,
    cardId,
  } = params;

  const cached = await getIdempotentResponse(db, sessionId, idempotencyKey);
  if (cached) return { ok: true, data: cached };

  const { data: session } = await db
    .from("game_sessions")
    .select("id, user_id, status, config_json, snapshot_json, session_version, started_at, updated_at")
    .eq("id", sessionId)
    .eq("mode", "draft")
    .maybeSingle();

  if (!session || session.user_id !== userId) {
    return { ok: false, status: 404, error: "Draft session not found." };
  }
  if (session.status !== "in_progress") {
    return { ok: false, status: 409, error: "Draft session already completed." };
  }
  if (Number(session.session_version) !== sessionVersion) {
    return { ok: false, status: 409, error: "Session state changed." };
  }

  const { data: existingSelectionsRaw } = await db
    .from("draft_selections")
    .select(
      "slot_index, slot_code, offered_card_ids, special_roll_triggered, chosen_card_id, chosen_player_id, chosen_rating, is_captain"
    )
    .eq("session_id", session.id);
  const selections = (existingSelectionsRaw ?? []) as unknown as DraftSelectionRow[];

  const config = (session.config_json ?? {}) as { offeredFormationIds?: string[] };
  const snapshot = (session.snapshot_json ?? {}) as {
    chosenFormationId?: string | null;
    captainSlotIndex?: number | null;
  };
  const nextVersion = sessionVersion + 1;

  if (action === "select_formation") {
    if (!formationId || !(config.offeredFormationIds ?? []).includes(formationId)) {
      return { ok: false, status: 400, error: "Formation not in offered pool." };
    }
    if (selections.length > 0) {
      return { ok: false, status: 409, error: "Formation already locked after picking a slot." };
    }

    const { data: updated, error } = await db
      .from("game_sessions")
      .update({
        snapshot_json: { ...snapshot, chosenFormationId: formationId },
        session_version: nextVersion,
      })
      .eq("id", session.id)
      .eq("session_version", sessionVersion)
      .select("id, session_version, status, config_json, snapshot_json, updated_at")
      .single();

    if (error || !updated) {
      return { ok: false, status: 409, error: "Concurrent update conflict." };
    }

    const payload = projectDraftView(
      updated as unknown as Parameters<typeof projectDraftView>[0],
      selections
    );
    await saveIdempotentAction(db, session.id, userId, action, idempotencyKey, nextVersion, payload);
    return { ok: true, data: payload };
  }

  const chosenFormationId = snapshot.chosenFormationId;
  if (!chosenFormationId) {
    return { ok: false, status: 400, error: "Select a formation first." };
  }

  const formations = await loadPublishedFormations(db);
  const formation = formations.find((f) => f.id === chosenFormationId);
  if (!formation) {
    return { ok: false, status: 400, error: "Selected formation unavailable." };
  }

  const allCards = await loadPublishedPlayerCards(db);
  const cardsById = new Map(allCards.map((c) => [c.cardId, c]));

  if (action === "open_slot") {
    if (!slotIndex || slotIndex < 1 || slotIndex > 11) {
      return { ok: false, status: 400, error: "Invalid slot index." };
    }
    const slotDef = formation.slots.find((s) => s.slotIndex === slotIndex);
    if (!slotDef) {
      return { ok: false, status: 400, error: "Slot definition missing." };
    }
    const lockedPlayerIds = new Set(
      selections.map((s) => s.chosen_player_id).filter((id): id is string => Boolean(id))
    );
    const existingSlot = selections.find((s) => s.slot_index === slotIndex);
    if (existingSlot?.chosen_card_id) {
      return { ok: false, status: 409, error: "Slot already locked." };
    }

    if (existingSlot) {
      const reconciledIds = reconcileSlotOffer(
        existingSlot.offered_card_ids,
        existingSlot.special_roll_triggered,
        slotDef,
        allCards,
        lockedPlayerIds
      );
      await db
        .from("draft_selections")
        .update({ offered_card_ids: reconciledIds })
        .eq("session_id", session.id)
        .eq("slot_index", slotIndex);
    } else {
      const offer = generateSlotOffer(slotDef, allCards, lockedPlayerIds);
      await db.from("draft_selections").insert({
        session_id: session.id,
        slot_index: slotIndex,
        slot_code: slotDef.slotCode,
        offered_card_ids: offer.cardIds,
        special_roll_triggered: offer.specialRollTriggered,
      });
    }

    const { data: updatedSession, error } = await db
      .from("game_sessions")
      .update({ session_version: nextVersion })
      .eq("id", session.id)
      .eq("session_version", sessionVersion)
      .select("id, session_version, status, config_json, snapshot_json, updated_at")
      .single();

    if (error || !updatedSession) {
      return { ok: false, status: 409, error: "Concurrent update conflict." };
    }

    const { data: refreshedSelections } = await db
      .from("draft_selections")
      .select(
        "slot_index, slot_code, offered_card_ids, special_roll_triggered, chosen_card_id, chosen_player_id, chosen_rating, is_captain"
      )
      .eq("session_id", session.id);

    const payload = projectDraftView(
      updatedSession as unknown as Parameters<typeof projectDraftView>[0],
      (refreshedSelections ?? []) as unknown as DraftSelectionRow[]
    );
    await saveIdempotentAction(db, session.id, userId, action, idempotencyKey, nextVersion, payload);
    return { ok: true, data: payload };
  }

  if (action === "lock_slot") {
    if (!slotIndex || !cardId) {
      return { ok: false, status: 400, error: "Missing slotIndex or cardId." };
    }
    const existingSlot = selections.find((s) => s.slot_index === slotIndex);
    if (!existingSlot) {
      return { ok: false, status: 400, error: "Open the slot before locking a card." };
    }
    if (existingSlot.chosen_card_id) {
      return { ok: false, status: 409, error: "This slot is already locked." };
    }
    if (!existingSlot.offered_card_ids.includes(cardId)) {
      return { ok: false, status: 400, error: "Selected card was not offered for this slot." };
    }

    const chosenCard = cardsById.get(cardId);
    if (!chosenCard) {
      return { ok: false, status: 400, error: "Card no longer exists." };
    }
    if (selections.some((s) => s.chosen_player_id === chosenCard.playerId)) {
      return { ok: false, status: 409, error: "Player already selected in another slot." };
    }

    const { error: lockErr } = await db
      .from("draft_selections")
      .update({
        chosen_card_id: chosenCard.cardId,
        chosen_player_id: chosenCard.playerId,
        chosen_rating: chosenCard.rating,
        card_snapshot_json: {
          cardId: chosenCard.cardId,
          playerId: chosenCard.playerId,
          name: chosenCard.name,
          rating: chosenCard.rating,
          primaryPosition: chosenCard.primaryPosition,
          clubName: chosenCard.clubName,
          crestPath: chosenCard.crestPath,
          photoPath: chosenCard.photoPath,
        },
        locked_at: new Date().toISOString(),
      })
      .eq("session_id", session.id)
      .eq("slot_index", slotIndex)
      .is("chosen_card_id", null);

    if (lockErr) {
      return { ok: false, status: 409, error: "Unable to lock card on this slot." };
    }

    const { data: updatedSession, error } = await db
      .from("game_sessions")
      .update({
        current_index: selections.filter((s) => s.chosen_card_id).length + 1,
        session_version: nextVersion,
      })
      .eq("id", session.id)
      .eq("session_version", sessionVersion)
      .select("id, session_version, status, config_json, snapshot_json, updated_at")
      .single();

    if (error || !updatedSession) {
      return { ok: false, status: 409, error: "Concurrent update conflict." };
    }

    const { data: refreshedSelections } = await db
      .from("draft_selections")
      .select(
        "slot_index, slot_code, offered_card_ids, special_roll_triggered, chosen_card_id, chosen_player_id, chosen_rating, is_captain"
      )
      .eq("session_id", session.id);

    const payload = projectDraftView(
      updatedSession as unknown as Parameters<typeof projectDraftView>[0],
      (refreshedSelections ?? []) as unknown as DraftSelectionRow[]
    );
    await saveIdempotentAction(db, session.id, userId, action, idempotencyKey, nextVersion, payload);
    return { ok: true, data: payload };
  }

  // set_captain & complete Draft!
  if (!slotIndex || slotIndex < 1 || slotIndex > 11) {
    return { ok: false, status: 400, error: "Invalid captain slotIndex." };
  }
  const lockedSlots = selections.filter((s) => s.chosen_card_id && s.chosen_rating !== null);
  if (lockedSlots.length !== 11) {
    return { ok: false, status: 400, error: "All 11 positions must be locked before naming a captain." };
  }

  const ratings = lockedSlots.map((s) => Number(s.chosen_rating));
  const { exactAverage } = computeTeamRating(ratings);

  await db
    .from("draft_selections")
    .update({ is_captain: false })
    .eq("session_id", session.id);

  await db
    .from("draft_selections")
    .update({ is_captain: true })
    .eq("session_id", session.id)
    .eq("slot_index", slotIndex);

  const { data: completedSession, error: cErr } = await db
    .from("game_sessions")
    .update({
      status: "completed",
      score: exactAverage,
      completed_at: new Date().toISOString(),
      snapshot_json: {
        chosenFormationId: formation.id,
        captainSlotIndex: slotIndex,
      },
      session_version: nextVersion,
    })
    .eq("id", session.id)
    .eq("session_version", sessionVersion)
    .select("id, session_version, status, config_json, snapshot_json, updated_at")
    .single();

  if (cErr || !completedSession) {
    return { ok: false, status: 409, error: "Concurrent completion conflict." };
  }

  await finalizeResultAndRecord({
    db,
    sessionId: session.id,
    userId,
    mode: "draft",
    scoreNumeric: exactAverage,
    maxScore: 99,
    startedAt: session.started_at,
    metadataJson: {
      formationId: formation.id,
      formationCode: formation.code,
      exactRating: exactAverage,
      captainSlotIndex: slotIndex,
      picks: lockedSlots
        .sort((a, b) => a.slot_index - b.slot_index)
        .map((s) => ({
          slotIndex: s.slot_index,
          cardId: s.chosen_card_id,
          rating: s.chosen_rating,
        })),
    },
    categoryKey: "draft:best",
  });

  const { data: refreshedSelections } = await db
    .from("draft_selections")
    .select(
      "slot_index, slot_code, offered_card_ids, special_roll_triggered, chosen_card_id, chosen_player_id, chosen_rating, is_captain"
    )
    .eq("session_id", session.id);

  const payload = projectDraftView(
    completedSession as unknown as Parameters<typeof projectDraftView>[0],
    (refreshedSelections ?? []) as unknown as DraftSelectionRow[]
  );
  await saveIdempotentAction(db, session.id, userId, action, idempotencyKey, nextVersion, payload);
  return { ok: true, data: payload };
}

// =====================================================================
// MODE 3 : QUIZ DES 5 GRANDS CHAMPIONNATS
// =====================================================================

interface PrivateQuizTarget {
  questionId: string;
  leagueId: string;
  difficulty: number;
  prompt: LocalizedText;
  explanation: LocalizedText;
  correctOptionId: string;
  options: Array<{ id: string; text: LocalizedText }>;
}

interface QuizRoundRow {
  id: string;
  round_index: number;
  private_target_json: PrivateQuizTarget;
  public_state_json: { selectedOptionId?: string | null };
  points_earned: number;
  expires_at: string | null;
  status: "pending" | "active" | "correct" | "incorrect" | "expired";
}

function projectQuizView(
  session: {
    id: string;
    session_version: number;
    status: string;
    current_index: number;
    score: number;
    config_json: {
      leagueFilter: LeagueFilter;
      themeFilter: QuizThemeFilter;
      length: QuizLength;
    };
  },
  rounds: QuizRoundRow[],
  locale: Locale
) {
  return {
    sessionId: session.id,
    sessionVersion: Number(session.session_version),
    leagueFilter: session.config_json.leagueFilter,
    themeFilter: session.config_json.themeFilter,
    length: session.config_json.length,
    currentIndex: Number(session.current_index),
    completed: session.status === "completed",
    score: Number(session.score),
    rounds: rounds.map((r) => {
      const target = r.private_target_json;
      const resolved =
        r.status === "correct" || r.status === "incorrect" || r.status === "expired";
      return {
        roundIndex: r.round_index,
        leagueId: target.leagueId,
        difficulty: target.difficulty,
        prompt: loc(target.prompt, locale),
        options: target.options.map((o) => ({
          id: o.id,
          text: loc(o.text, locale),
        })),
        status: r.status,
        selectedOptionId: r.public_state_json?.selectedOptionId ?? null,
        correctOptionId: resolved ? target.correctOptionId : null,
        explanation: resolved ? loc(target.explanation, locale) : null,
        expiresAtMs: r.expires_at ? new Date(r.expires_at).getTime() : null,
      };
    }),
  };
}

async function expireStaleQuizRoundIfNeeded(
  db: AdminDb,
  session: { id: string; current_index: number; status: string },
  rounds: QuizRoundRow[]
): Promise<QuizRoundRow[]> {
  if (session.status !== "in_progress") return rounds;
  const cur = rounds[Number(session.current_index)];
  if (!cur || cur.status !== "active" || !cur.expires_at) return rounds;

  const expiresMs = new Date(cur.expires_at).getTime();
  if (!isQuizQuestionExpired(expiresMs, Date.now(), 350)) {
    return rounds;
  }

  await db
    .from("game_rounds")
    .update({ status: "expired", resolved_at: new Date().toISOString() })
    .eq("id", cur.id)
    .eq("status", "active");

  return rounds.map((r) => (r.id === cur.id ? { ...r, status: "expired" } : r));
}

export async function createQuizSessionServer(params: {
  db: AdminDb;
  userId: string;
  leagueFilter: LeagueFilter;
  themeFilter: QuizThemeFilter;
  length: QuizLength;
  locale: Locale;
  idempotencyKey: string;
}) {
  const { db, userId, leagueFilter, themeFilter, length, locale, idempotencyKey } = params;

  const { data: prior } = await db
    .from("game_actions")
    .select("response_json")
    .eq("user_id", userId)
    .eq("action_type", "quiz:create")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (prior?.response_json) {
    return prior.response_json as {
      quiz: ReturnType<typeof projectQuizView>;
      serverNowMs: number;
    };
  }

  await db
    .from("game_sessions")
    .update({ status: "abandoned" })
    .eq("user_id", userId)
    .eq("mode", "quiz")
    .eq("status", "in_progress");

  const pool = await loadPublishedQuizPool(db, { leagueFilter, themeFilter });
  const selected = selectQuizQuestions(pool, leagueFilter, themeFilter, length);

  const { data: session, error: sErr } = await db
    .from("game_sessions")
    .insert({
      user_id: userId,
      mode: "quiz",
      status: "in_progress",
      config_json: { leagueFilter, themeFilter, length },
      current_index: 0,
      score: 0,
      session_version: 1,
    })
    .select("id, session_version, status, current_index, score, config_json")
    .single();

  if (sErr || !session) {
    throw new Error("Unable to create Quiz session.");
  }

  const nowMs = Date.now();
  const roundInserts = selected.map((q, idx) => {
    const shuffledOptions = [...q.options].sort(() => Math.random() - 0.5);
    const correctOption = q.options.find((o) => o.isCorrect)!;
    const target: PrivateQuizTarget = {
      questionId: q.id,
      leagueId: q.leagueId,
      difficulty: q.difficulty,
      prompt: q.prompt,
      explanation: q.explanation,
      correctOptionId: correctOption.id,
      options: shuffledOptions.map((o) => ({ id: o.id, text: o.text })),
    };

    return {
      session_id: session.id,
      round_index: idx,
      private_target_json: target,
      public_state_json: { selectedOptionId: null },
      attempts_used: 0,
      points_earned: 0,
      status: idx === 0 ? "active" : "pending",
      started_at: idx === 0 ? new Date(nowMs).toISOString() : null,
      expires_at:
        idx === 0
          ? new Date(nowMs + QUIZ_DURATION_SECONDS * 1000).toISOString()
          : null,
    };
  });

  const { data: insertedRounds, error: rErr } = await db
    .from("game_rounds")
    .insert(roundInserts)
    .select("id, round_index, private_target_json, public_state_json, points_earned, expires_at, status")
    .order("round_index", { ascending: true });

  if (rErr || !insertedRounds) {
    throw new Error("Unable to create Quiz rounds.");
  }

  const payload = {
    quiz: projectQuizView(
      session as unknown as Parameters<typeof projectQuizView>[0],
      insertedRounds as unknown as QuizRoundRow[],
      locale
    ),
    serverNowMs: Date.now(),
  };

  await saveIdempotentAction(db, session.id, userId, "quiz:create", idempotencyKey, 1, payload);
  return payload;
}

export async function getQuizSessionViewServer(params: {
  db: AdminDb;
  userId: string;
  sessionId?: string | null;
  locale: Locale;
}) {
  const { db, userId, sessionId, locale } = params;

  let query = db
    .from("game_sessions")
    .select("id, user_id, session_version, status, current_index, score, config_json")
    .eq("user_id", userId)
    .eq("mode", "quiz");

  if (sessionId) {
    query = query.eq("id", sessionId);
  } else {
    query = query.eq("status", "in_progress").order("updated_at", { ascending: false }).limit(1);
  }

  const { data: session } = await query.maybeSingle();
  if (!session) {
    return { quiz: null, serverNowMs: Date.now() };
  }

  const { data: roundsRaw } = await db
    .from("game_rounds")
    .select("id, round_index, private_target_json, public_state_json, points_earned, expires_at, status")
    .eq("session_id", session.id)
    .order("round_index", { ascending: true });

  const rounds = await expireStaleQuizRoundIfNeeded(
    db,
    session,
    (roundsRaw ?? []) as unknown as QuizRoundRow[]
  );

  return {
    quiz: projectQuizView(
      session as unknown as Parameters<typeof projectQuizView>[0],
      rounds,
      locale
    ),
    serverNowMs: Date.now(),
  };
}

export async function answerQuizQuestionServer(params: {
  db: AdminDb;
  userId: string;
  sessionId: string;
  sessionVersion: number;
  roundIndex: number;
  optionId: string | null;
  locale: Locale;
  idempotencyKey: string;
}): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const {
    db,
    userId,
    sessionId,
    sessionVersion,
    roundIndex,
    optionId,
    locale,
    idempotencyKey,
  } = params;

  const cached = await getIdempotentResponse(db, sessionId, idempotencyKey);
  if (cached) return { ok: true, data: cached };

  const { data: session } = await db
    .from("game_sessions")
    .select("id, user_id, status, session_version, current_index, score, config_json")
    .eq("id", sessionId)
    .eq("mode", "quiz")
    .maybeSingle();

  if (!session || session.user_id !== userId) {
    return { ok: false, status: 404, error: "Quiz session not found." };
  }
  if (session.status !== "in_progress") {
    return { ok: false, status: 409, error: "Quiz already finished." };
  }
  if (Number(session.session_version) !== sessionVersion) {
    return { ok: false, status: 409, error: "Session state changed." };
  }
  if (Number(session.current_index) !== roundIndex) {
    return { ok: false, status: 409, error: "Not the active question." };
  }

  const { data: roundsRaw } = await db
    .from("game_rounds")
    .select("id, round_index, private_target_json, public_state_json, points_earned, expires_at, status")
    .eq("session_id", session.id)
    .order("round_index", { ascending: true });

  const rounds = (roundsRaw ?? []) as unknown as QuizRoundRow[];
  const round = rounds[roundIndex];
  if (!round || round.status !== "active") {
    return { ok: false, status: 409, error: "Question already answered or expired." };
  }

  const nowMs = Date.now();
  const expiresMs = round.expires_at ? new Date(round.expires_at).getTime() : 0;
  const expired = optionId === null || (expiresMs > 0 && isQuizQuestionExpired(expiresMs, nowMs, 350));

  const target = round.private_target_json;
  if (!expired && !target.options.some((o) => o.id === optionId)) {
    return { ok: false, status: 400, error: "Invalid answer option." };
  }

  const isCorrect = !expired && optionId === target.correctOptionId;
  const nextStatus: QuizRoundRow["status"] = expired
    ? "expired"
    : isCorrect
    ? "correct"
    : "incorrect";
  const nextPoints = isCorrect ? 1 : 0;
  const selectedOption = expired ? null : optionId;

  await db
    .from("game_rounds")
    .update({
      status: nextStatus,
      points_earned: nextPoints,
      attempts_used: expired ? 0 : 1,
      public_state_json: { selectedOptionId: selectedOption },
      resolved_at: new Date(nowMs).toISOString(),
    })
    .eq("id", round.id);

  const updatedRounds = rounds.map((r) =>
    r.id === round.id
      ? {
          ...r,
          status: nextStatus,
          points_earned: nextPoints,
          public_state_json: { selectedOptionId: selectedOption },
        }
      : r
  );
  const newScore = updatedRounds.reduce((acc, r) => acc + Number(r.points_earned), 0);
  const nextVersion = sessionVersion + 1;

  const { data: bumped, error: bErr } = await db
    .from("game_sessions")
    .update({
      score: newScore,
      session_version: nextVersion,
    })
    .eq("id", session.id)
    .eq("session_version", sessionVersion)
    .select("id, session_version, status, current_index, score, config_json")
    .single();

  if (bErr || !bumped) {
    return { ok: false, status: 409, error: "Concurrent answer conflict." };
  }

  const payload = {
    quiz: projectQuizView(
      bumped as unknown as Parameters<typeof projectQuizView>[0],
      updatedRounds,
      locale
    ),
    serverNowMs: Date.now(),
  };

  await saveIdempotentAction(db, session.id, userId, "quiz:answer", idempotencyKey, nextVersion, payload);
  return { ok: true, data: payload };
}

export async function advanceQuizQuestionServer(params: {
  db: AdminDb;
  userId: string;
  sessionId: string;
  sessionVersion: number;
  locale: Locale;
  idempotencyKey: string;
}): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const { db, userId, sessionId, sessionVersion, locale, idempotencyKey } = params;

  const cached = await getIdempotentResponse(db, sessionId, idempotencyKey);
  if (cached) return { ok: true, data: cached };

  const { data: session } = await db
    .from("game_sessions")
    .select("id, user_id, status, session_version, current_index, score, config_json, started_at")
    .eq("id", sessionId)
    .eq("mode", "quiz")
    .maybeSingle();

  if (!session || session.user_id !== userId) {
    return { ok: false, status: 404, error: "Quiz session not found." };
  }
  if (session.status !== "in_progress") {
    return { ok: false, status: 409, error: "Quiz already completed." };
  }
  if (Number(session.session_version) !== sessionVersion) {
    return { ok: false, status: 409, error: "Session state changed." };
  }

  const { data: roundsRaw } = await db
    .from("game_rounds")
    .select("id, round_index, private_target_json, public_state_json, points_earned, expires_at, status")
    .eq("session_id", session.id)
    .order("round_index", { ascending: true });

  const rounds = (roundsRaw ?? []) as unknown as QuizRoundRow[];
  const curIdx = Number(session.current_index);
  const currentRound = rounds[curIdx];
  if (!currentRound || currentRound.status === "active" || currentRound.status === "pending") {
    return { ok: false, status: 400, error: "Resolve current question before advancing." };
  }

  const nextVersion = sessionVersion + 1;
  const nextIdx = curIdx + 1;
  const totalQuestions = rounds.length;

  if (nextIdx >= totalQuestions) {
    const finalScore = rounds.filter((r) => r.status === "correct").length;
    const cfg = session.config_json as {
      leagueFilter: LeagueFilter;
      themeFilter: QuizThemeFilter;
      length: QuizLength;
    };

    const { data: completed, error: cErr } = await db
      .from("game_sessions")
      .update({
        status: "completed",
        score: finalScore,
        completed_at: new Date().toISOString(),
        session_version: nextVersion,
      })
      .eq("id", session.id)
      .eq("session_version", sessionVersion)
      .select("id, session_version, status, current_index, score, config_json")
      .single();

    if (cErr || !completed) {
      return { ok: false, status: 409, error: "Concurrent completion conflict." };
    }

    await finalizeResultAndRecord({
      db,
      sessionId: session.id,
      userId,
      mode: "quiz",
      leagueFilter: cfg.leagueFilter,
      themeFilter: cfg.themeFilter,
      questionCount: totalQuestions,
      scoreNumeric: finalScore,
      maxScore: totalQuestions,
      startedAt: session.started_at,
      metadataJson: {
        leagueFilter: cfg.leagueFilter,
        themeFilter: cfg.themeFilter,
        length: totalQuestions,
      },
      categoryKey: `quiz:${cfg.leagueFilter}:${cfg.themeFilter}:${totalQuestions}`,
    });

    const payload = {
      quiz: projectQuizView(
        completed as unknown as Parameters<typeof projectQuizView>[0],
        rounds,
        locale
      ),
      serverNowMs: Date.now(),
    };
    await saveIdempotentAction(db, session.id, userId, "quiz:finish", idempotencyKey, nextVersion, payload);
    return { ok: true, data: payload };
  }

  const nowMs = Date.now();
  const nextStarted = new Date(nowMs).toISOString();
  const nextExpires = new Date(nowMs + QUIZ_DURATION_SECONDS * 1000).toISOString();

  await db
    .from("game_rounds")
    .update({
      status: "active",
      started_at: nextStarted,
      expires_at: nextExpires,
    })
    .eq("session_id", session.id)
    .eq("round_index", nextIdx);

  const updatedRounds = rounds.map((r) =>
    r.round_index === nextIdx ? { ...r, status: "active" as const, expires_at: nextExpires } : r
  );

  const { data: bumped, error: nErr } = await db
    .from("game_sessions")
    .update({
      current_index: nextIdx,
      session_version: nextVersion,
    })
    .eq("id", session.id)
    .eq("session_version", sessionVersion)
    .select("id, session_version, status, current_index, score, config_json")
    .single();

  if (nErr || !bumped) {
    return { ok: false, status: 409, error: "Concurrent advance conflict." };
  }

  const payload = {
    quiz: projectQuizView(
      bumped as unknown as Parameters<typeof projectQuizView>[0],
      updatedRounds,
      locale
    ),
    serverNowMs: Date.now(),
  };
  await saveIdempotentAction(db, session.id, userId, "quiz:next", idempotencyKey, nextVersion, payload);
  return { ok: true, data: payload };
}
