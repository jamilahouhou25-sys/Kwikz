import type { Locale, LocalizedText } from "@/i18n/types";
import { isQuizQuestionExpired, QUIZ_DURATION_SECONDS, selectQuizQuestions } from "@/lib/game-engine/quiz";
import type { LeagueFilter, QuizLength, QuizQuestionItem, QuizThemeFilter } from "@/lib/game-engine/types";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { loadPublishedQuizPool } from "./catalog-db";

type AdminDb = ReturnType<typeof createServiceRoleClient>;

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateInviteCode(length = 6): string {
  let out = "KW";
  for (let i = 2; i < length; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]!;
  }
  return out;
}

function getGraceSeconds(): number {
  const n = Number(process.env.DUEL_ABANDON_GRACE_SECONDS ?? 60);
  return Number.isFinite(n) ? Math.min(300, Math.max(15, n)) : 60;
}

function getLobbyExpiryMinutes(): number {
  const n = Number(process.env.DUEL_LOBBY_EXPIRY_MINUTES ?? 30);
  return Number.isFinite(n) ? Math.min(180, Math.max(5, n)) : 30;
}

export interface DuelRoomPublicView {
  roomId: string;
  inviteCode: string;
  hostUserId: string;
  leagueFilter: LeagueFilter;
  themeFilter: QuizThemeFilter;
  questionCount: QuizLength;
  status: "lobby" | "in_progress" | "completed" | "abandoned" | "expired";
  currentRoundIndex: number;
  graceSeconds: number;
  winnerUserId: string | null;
  isDraw: boolean;
  countsForLeaderboard: boolean;
  rematchRoomId: string | null;
  serverNowMs: number;
  members: Array<{
    userId: string;
    username: string;
    avatarId: string;
    seatNumber: number;
    isReady: boolean;
    score: number;
    connectionState: "connected" | "reconnecting" | "disconnected";
    graceSecondsLeft: number | null;
  }>;
  currentRound: {
    roundIndex: number;
    leagueId: string;
    difficulty: number;
    prompt: string;
    options: Array<{ id: string; text: string }>;
    expiresAtMs: number | null;
    nextRoundAtMs: number | null;
    revealed: boolean;
    mySelectedOptionId: string | null;
    opponentAnswered: boolean;
    opponentSelectedOptionId: string | null;
    correctOptionId: string | null;
    explanation: string | null;
  } | null;
}

function loc(t: LocalizedText, locale: Locale): string {
  return t[locale] ?? t.fr;
}

async function persistDuelResultsIfFinalized(params: {
  db: AdminDb;
  room: {
    id: string;
    league_filter: string;
    theme_filter: string;
    question_count: number;
    counts_for_leaderboard: boolean;
    winner_user_id: string | null;
    is_draw: boolean;
    started_at: string | null;
  };
  members: Array<{ user_id: string; score: number }>;
}) {
  const { db, room, members } = params;
  if (!room.counts_for_leaderboard) return;

  const durationSeconds = room.started_at
    ? Math.max(0, Math.round((Date.now() - new Date(room.started_at).getTime()) / 1000))
    : null;

  for (const m of members) {
    const outcome = room.is_draw
      ? "draw"
      : room.winner_user_id === m.user_id
      ? "win"
      : "loss";

    await db.from("game_results").upsert(
      {
        duel_room_id: room.id,
        user_id: m.user_id,
        mode: "duel",
        league_filter: room.league_filter,
        theme_filter: room.theme_filter,
        question_count: room.question_count,
        score_numeric: m.score,
        max_score: room.question_count,
        duration_seconds: durationSeconds,
        outcome,
        metadata_json: { outcome, questionCount: room.question_count },
      },
      { onConflict: "duel_room_id,user_id" }
    );
  }
  await db.rpc("increment_analytics_daily", { p_metric: "completed_duels" });
}

export async function createDuelRoomServer(params: {
  db: AdminDb;
  userId: string;
  leagueFilter: LeagueFilter;
  themeFilter: QuizThemeFilter;
  questionCount: QuizLength;
}) {
  const { db, userId, leagueFilter, themeFilter, questionCount } = params;

  const pool = await loadPublishedQuizPool(db, { leagueFilter, themeFilter });
  if (pool.length < questionCount) {
    throw new Error("Insufficient published quiz questions for this configuration.");
  }

  let inviteCode = generateInviteCode(6);
  for (let i = 0; i < 6; i++) {
    const { data: clash } = await db
      .from("duel_rooms")
      .select("id")
      .eq("invite_code", inviteCode)
      .maybeSingle();
    if (!clash) break;
    inviteCode = generateInviteCode(7);
  }

  const expiresAt = new Date(Date.now() + getLobbyExpiryMinutes() * 60_000).toISOString();

  const { data: room, error } = await db
    .from("duel_rooms")
    .insert({
      invite_code: inviteCode,
      host_user_id: userId,
      league_filter: leagueFilter,
      theme_filter: themeFilter,
      question_count: questionCount,
      status: "lobby",
      grace_seconds: getGraceSeconds(),
      expires_at: expiresAt,
    })
    .select("id, invite_code")
    .single();

  if (error || !room) {
    throw new Error("Unable to create duel room.");
  }

  await db.from("duel_members").insert({
    room_id: room.id,
    user_id: userId,
    seat_number: 1,
    is_ready: false,
    score: 0,
    connection_state: "connected",
  });

  return { roomId: room.id, inviteCode: room.invite_code };
}

export async function joinDuelRoomByCodeServer(params: {
  db: AdminDb;
  userId: string;
  inviteCode: string;
}): Promise<{ ok: true; roomId: string } | { ok: false; status: number; error: string }> {
  const { db, userId, inviteCode } = params;

  const { data: room } = await db
    .from("duel_rooms")
    .select("id, status, expires_at")
    .eq("invite_code", inviteCode.toUpperCase())
    .maybeSingle();

  if (!room) {
    return { ok: false, status: 404, error: "Duel room not found." };
  }
  if (room.status === "expired" || new Date(room.expires_at).getTime() < Date.now()) {
    await db.from("duel_rooms").update({ status: "expired" }).eq("id", room.id);
    return { ok: false, status: 410, error: "This duel room invite has expired." };
  }

  const { data: members } = await db
    .from("duel_members")
    .select("user_id, seat_number")
    .eq("room_id", room.id);

  const list = members ?? [];
  if (list.some((m) => m.user_id === userId)) {
    return { ok: true, roomId: room.id };
  }
  if (room.status !== "lobby") {
    return { ok: false, status: 409, error: "This duel has already started." };
  }
  if (list.length >= 2) {
    return { ok: false, status: 409, error: "This duel room is already full (2/2 players)." };
  }

  const { error: jErr } = await db.from("duel_members").insert({
    room_id: room.id,
    user_id: userId,
    seat_number: 2,
    is_ready: false,
    score: 0,
    connection_state: "connected",
  });

  if (jErr) {
    return { ok: false, status: 409, error: "Unable to join room (it may already be full)." };
  }

  return { ok: true, roomId: room.id };
}

export async function getAndReconcileDuelRoom(params: {
  db: AdminDb;
  roomId: string;
  viewerUserId: string;
  locale: Locale;
  touchHeartbeat?: boolean;
}): Promise<{ ok: true; room: DuelRoomPublicView } | { ok: false; status: number; error: string }> {
  const { db, roomId, viewerUserId, locale, touchHeartbeat = true } = params;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const { data: room } = await db
    .from("duel_rooms")
    .select("*")
    .eq("id", roomId)
    .maybeSingle();

  if (!room) {
    return { ok: false, status: 404, error: "Duel room not found." };
  }

  const { data: membersRaw } = await db
    .from("duel_members")
    .select("*")
    .eq("room_id", roomId)
    .order("seat_number", { ascending: true });

  let members = membersRaw ?? [];
  const callerMember = members.find((m) => m.user_id === viewerUserId);
  if (!callerMember) {
    return { ok: false, status: 403, error: "You are not a member of this duel room." };
  }

  if (touchHeartbeat) {
    await db
      .from("duel_members")
      .update({
        connection_state: "connected",
        last_seen_at: nowIso,
        disconnected_at: null,
      })
      .eq("room_id", roomId)
      .eq("user_id", viewerUserId);

    members = members.map((m) =>
      m.user_id === viewerUserId
        ? { ...m, connection_state: "connected", last_seen_at: nowIso, disconnected_at: null }
        : m
    );
  }

  // Expire inactive lobby
  if (room.status === "lobby" && nowMs > new Date(room.expires_at).getTime()) {
    await db.from("duel_rooms").update({ status: "expired" }).eq("id", room.id);
    room.status = "expired";
  }

  // Handle disconnects & round transitions for in-progress rooms
  if (room.status === "in_progress") {
    const graceMs = Number(room.grace_seconds) * 1000;
    const silentThresholdMs = 15_000;

    for (const m of members) {
      const lastSeenMs = new Date(m.last_seen_at).getTime();
      if (m.user_id !== viewerUserId && nowMs - lastSeenMs > silentThresholdMs) {
        if (!m.disconnected_at) {
          await db
            .from("duel_members")
            .update({ connection_state: "disconnected", disconnected_at: nowIso })
            .eq("room_id", room.id)
            .eq("user_id", m.user_id);
          m.connection_state = "disconnected";
          m.disconnected_at = nowIso;
        }
      }
    }

    const timedOutMembers = members.filter(
      (m) => m.disconnected_at && nowMs - new Date(m.disconnected_at).getTime() >= graceMs
    );

    if (timedOutMembers.length > 0) {
      const connectedOpponent = members.find(
        (m) => !timedOutMembers.some((t) => t.user_id === m.user_id)
      );
      const countsForLeaderboard =
        Boolean(connectedOpponent) && Number(room.current_round_index) >= 2;

      await db
        .from("duel_rooms")
        .update({
          status: "abandoned",
          winner_user_id: connectedOpponent?.user_id ?? null,
          is_draw: false,
          counts_for_leaderboard: countsForLeaderboard,
          completed_at: nowIso,
        })
        .eq("id", room.id)
        .eq("status", "in_progress");

      room.status = "abandoned";
      room.winner_user_id = connectedOpponent?.user_id ?? null;
      room.counts_for_leaderboard = countsForLeaderboard;

      await persistDuelResultsIfFinalized({ db, room, members });
    }
  }

  const { data: roundsRaw } = await db
    .from("duel_rounds")
    .select("*")
    .eq("room_id", room.id)
    .order("round_index", { ascending: true });
  const rounds = roundsRaw ?? [];

  let activeRound = rounds[Number(room.current_round_index)] ?? null;

  if (room.status === "in_progress" && activeRound) {
    const { data: answersRaw } = await db
      .from("duel_answers")
      .select("user_id, selected_option_id, is_correct")
      .eq("round_id", activeRound.id);
    const answers = answersRaw ?? [];

    const bothAnswered = answers.length >= Math.min(2, members.length);
    const timerExpired =
      activeRound.expires_at !== null &&
      isQuizQuestionExpired(new Date(activeRound.expires_at).getTime(), nowMs, 350);

    if (!activeRound.revealed_at && (bothAnswered || timerExpired)) {
      const nextRoundAt = new Date(nowMs + 5000).toISOString();
      await db
        .from("duel_rounds")
        .update({ revealed_at: nowIso, next_round_at: nextRoundAt })
        .eq("id", activeRound.id)
        .is("revealed_at", null);

      // Recompute authoritative member scores across all answers in this room
      const { data: allRoomAnswers } = await db
        .from("duel_answers")
        .select("user_id, is_correct")
        .eq("room_id", room.id);

      const scoreMap = new Map<string, number>();
      for (const a of allRoomAnswers ?? []) {
        if (a.is_correct) {
          scoreMap.set(a.user_id, (scoreMap.get(a.user_id) ?? 0) + 1);
        }
      }
      for (const m of members) {
        const s = scoreMap.get(m.user_id) ?? 0;
        m.score = s;
        await db
          .from("duel_members")
          .update({ score: s })
          .eq("room_id", room.id)
          .eq("user_id", m.user_id);
      }

      activeRound = {
        ...activeRound,
        revealed_at: nowIso,
        next_round_at: nextRoundAt,
      };
    }

    // Advance after 5-second reveal transition pause
    if (
      activeRound.revealed_at &&
      activeRound.next_round_at &&
      nowMs >= new Date(activeRound.next_round_at).getTime()
    ) {
      const nextIndex = Number(room.current_round_index) + 1;
      if (nextIndex >= Number(room.question_count)) {
        const sorted = [...members].sort((a, b) => Number(b.score) - Number(a.score));
        const top = sorted[0];
        const second = sorted[1];
        const isDraw = Boolean(top && second && Number(top.score) === Number(second.score));
        const winnerId = isDraw ? null : top?.user_id ?? null;

        await db
          .from("duel_rooms")
          .update({
            status: "completed",
            winner_user_id: winnerId,
            is_draw: isDraw,
            completed_at: nowIso,
          })
          .eq("id", room.id)
          .eq("status", "in_progress");

        room.status = "completed";
        room.winner_user_id = winnerId;
        room.is_draw = isDraw;
        await persistDuelResultsIfFinalized({ db, room, members });
      } else {
        const nextStarted = nowIso;
        const nextExpires = new Date(nowMs + QUIZ_DURATION_SECONDS * 1000).toISOString();

        await db
          .from("duel_rounds")
          .update({ started_at: nextStarted, expires_at: nextExpires })
          .eq("room_id", room.id)
          .eq("round_index", nextIndex)
          .is("started_at", null);

        await db
          .from("duel_rooms")
          .update({ current_round_index: nextIndex })
          .eq("id", room.id)
          .eq("current_round_index", room.current_round_index);

        room.current_round_index = nextIndex;
        const nextRoundRow = rounds[nextIndex];
        if (nextRoundRow) {
          activeRound = {
            ...nextRoundRow,
            started_at: nextStarted,
            expires_at: nextExpires,
          };
        }
      }
    }
  }

  // Load member profiles
  const { data: profiles } = await db
    .from("profiles")
    .select("id, username_display, avatar_id")
    .in(
      "id",
      members.map((m) => m.user_id)
    );
  const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));

  let projectedRound: DuelRoomPublicView["currentRound"] = null;
  if (activeRound && (room.status === "in_progress" || room.status === "completed")) {
    const pool = await loadPublishedQuizPool(db, {});
    const question: QuizQuestionItem | undefined = pool.find(
      (q) => q.id === activeRound.question_id
    );
    const { data: roundAnswers } = await db
      .from("duel_answers")
      .select("user_id, selected_option_id")
      .eq("round_id", activeRound.id);

    const myAns = (roundAnswers ?? []).find((a) => a.user_id === viewerUserId);
    const oppAns = (roundAnswers ?? []).find((a) => a.user_id !== viewerUserId);
    const revealed = Boolean(activeRound.revealed_at);

    if (question) {
      const optById = new Map(question.options.map((o) => [o.id, o]));
      const orderedOpts = ((activeRound.option_order as string[]) ?? [])
        .map((id) => optById.get(id))
        .filter((o): o is NonNullable<typeof o> => Boolean(o));
      const correctOpt = question.options.find((o) => o.isCorrect);

      projectedRound = {
        roundIndex: Number(activeRound.round_index),
        leagueId: question.leagueId,
        difficulty: question.difficulty,
        prompt: loc(question.prompt, locale),
        options: orderedOpts.map((o) => ({ id: o.id, text: loc(o.text, locale) })),
        expiresAtMs: activeRound.expires_at ? new Date(activeRound.expires_at).getTime() : null,
        nextRoundAtMs: activeRound.next_round_at
          ? new Date(activeRound.next_round_at).getTime()
          : null,
        revealed,
        mySelectedOptionId: myAns?.selected_option_id ?? null,
        opponentAnswered: Boolean(oppAns),
        opponentSelectedOptionId: revealed ? oppAns?.selected_option_id ?? null : null,
        correctOptionId: revealed ? correctOpt?.id ?? null : null,
        explanation: revealed ? loc(question.explanation, locale) : null,
      };
    }
  }

  return {
    ok: true,
    room: {
      roomId: room.id,
      inviteCode: room.invite_code,
      hostUserId: room.host_user_id,
      leagueFilter: room.league_filter as LeagueFilter,
      themeFilter: room.theme_filter as QuizThemeFilter,
      questionCount: Number(room.question_count) as QuizLength,
      status: room.status,
      currentRoundIndex: Number(room.current_round_index),
      graceSeconds: Number(room.grace_seconds),
      winnerUserId: room.winner_user_id ?? null,
      isDraw: Boolean(room.is_draw),
      countsForLeaderboard: Boolean(room.counts_for_leaderboard),
      rematchRoomId: room.rematch_room_id ?? null,
      serverNowMs: nowMs,
      members: members.map((m) => {
        const p = profMap.get(m.user_id);
        let graceLeft: number | null = null;
        if (m.disconnected_at && room.status === "in_progress") {
          const elapsed = (nowMs - new Date(m.disconnected_at).getTime()) / 1000;
          graceLeft = Math.max(0, Math.ceil(Number(room.grace_seconds) - elapsed));
        }
        return {
          userId: m.user_id,
          username: p?.username_display ?? "Player",
          avatarId: p?.avatar_id ?? "shield-mint",
          seatNumber: Number(m.seat_number),
          isReady: Boolean(m.is_ready),
          score: Number(m.score),
          connectionState: m.connection_state,
          graceSecondsLeft: graceLeft,
        };
      }),
      currentRound: projectedRound,
    },
  };
}

export async function startDuelRoomServer(params: {
  db: AdminDb;
  roomId: string;
  userId: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { db, roomId, userId } = params;

  const { data: room } = await db
    .from("duel_rooms")
    .select("*")
    .eq("id", roomId)
    .maybeSingle();

  if (!room) return { ok: false, status: 404, error: "Room not found." };
  if (room.host_user_id !== userId) {
    return { ok: false, status: 403, error: "Only the room host can start the duel." };
  }
  if (room.status !== "lobby") {
    return { ok: false, status: 409, error: "Duel is not in lobby state." };
  }

  const { data: members } = await db
    .from("duel_members")
    .select("user_id, is_ready")
    .eq("room_id", roomId);

  if (!members || members.length < 2) {
    return { ok: false, status: 400, error: "Waiting for a second player to join." };
  }
  if (!members.every((m) => m.is_ready)) {
    return { ok: false, status: 400, error: "Both players must be ready before starting." };
  }

  const pool = await loadPublishedQuizPool(db, {
    leagueFilter: room.league_filter as LeagueFilter,
    themeFilter: room.theme_filter as QuizThemeFilter,
  });
  const selected = selectQuizQuestions(
    pool,
    room.league_filter as LeagueFilter,
    room.theme_filter as QuizThemeFilter,
    Number(room.question_count) as QuizLength
  );

  const nowMs = Date.now();
  const roundInserts = selected.map((q, idx) => {
    const shuffledOptions = [...q.options].sort(() => Math.random() - 0.5);
    return {
      room_id: room.id,
      round_index: idx,
      question_id: q.id,
      option_order: shuffledOptions.map((o) => o.id),
      started_at: idx === 0 ? new Date(nowMs).toISOString() : null,
      expires_at:
        idx === 0
          ? new Date(nowMs + QUIZ_DURATION_SECONDS * 1000).toISOString()
          : null,
    };
  });

  await db.from("duel_rounds").insert(roundInserts);
  await db
    .from("duel_rooms")
    .update({
      status: "in_progress",
      current_round_index: 0,
      started_at: new Date(nowMs).toISOString(),
    })
    .eq("id", room.id);

  return { ok: true };
}

export async function submitDuelAnswerServer(params: {
  db: AdminDb;
  roomId: string;
  userId: string;
  roundIndex: number;
  optionId: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { db, roomId, userId, roundIndex, optionId } = params;

  const { data: room } = await db
    .from("duel_rooms")
    .select("id, status, current_round_index")
    .eq("id", roomId)
    .maybeSingle();

  if (!room || room.status !== "in_progress") {
    return { ok: false, status: 409, error: "Duel is not active." };
  }
  if (Number(room.current_round_index) !== roundIndex) {
    return { ok: false, status: 409, error: "Not the active round." };
  }

  const { data: round } = await db
    .from("duel_rounds")
    .select("id, question_id, option_order, expires_at, revealed_at")
    .eq("room_id", roomId)
    .eq("round_index", roundIndex)
    .maybeSingle();

  if (!round || round.revealed_at) {
    return { ok: false, status: 409, error: "Round already revealed." };
  }
  if (
    round.expires_at &&
    isQuizQuestionExpired(new Date(round.expires_at).getTime(), Date.now(), 350)
  ) {
    return { ok: false, status: 409, error: "Time expired for this question." };
  }

  if (!(round.option_order as string[]).includes(optionId)) {
    return { ok: false, status: 400, error: "Invalid option for this round." };
  }

  const { data: optRow } = await db
    .from("quiz_options")
    .select("is_correct")
    .eq("id", optionId)
    .eq("question_id", round.question_id)
    .maybeSingle();

  if (!optRow) {
    return { ok: false, status: 400, error: "Option mismatch." };
  }

  const { error: aErr } = await db.from("duel_answers").insert({
    round_id: round.id,
    room_id: roomId,
    user_id: userId,
    selected_option_id: optionId,
    is_correct: Boolean(optRow.is_correct),
  });

  if (aErr) {
    return { ok: false, status: 409, error: "You have already submitted an answer." };
  }

  return { ok: true };
}

export async function createRematchRoomServer(params: {
  db: AdminDb;
  roomId: string;
  userId: string;
}): Promise<{ ok: true; nextRoomId: string } | { ok: false; status: number; error: string }> {
  const { db, roomId, userId } = params;
  const { data: oldRoom } = await db
    .from("duel_rooms")
    .select("*")
    .eq("id", roomId)
    .maybeSingle();

  if (!oldRoom) return { ok: false, status: 404, error: "Room not found." };
  if (oldRoom.rematch_room_id) {
    return { ok: true, nextRoomId: oldRoom.rematch_room_id };
  }

  const { data: members } = await db
    .from("duel_members")
    .select("user_id, seat_number")
    .eq("room_id", roomId)
    .order("seat_number", { ascending: true });

  if (!members || !members.some((m) => m.user_id === userId)) {
    return { ok: false, status: 403, error: "Not a member of this room." };
  }

  const created = await createDuelRoomServer({
    db,
    userId: oldRoom.host_user_id,
    leagueFilter: oldRoom.league_filter as LeagueFilter,
    themeFilter: oldRoom.theme_filter as QuizThemeFilter,
    questionCount: Number(oldRoom.question_count) as QuizLength,
  });

  const seat2 = members.find((m) => m.user_id !== oldRoom.host_user_id);
  if (seat2) {
    await db.from("duel_members").insert({
      room_id: created.roomId,
      user_id: seat2.user_id,
      seat_number: 2,
      is_ready: false,
      score: 0,
      connection_state: "connected",
    });
  }

  await db
    .from("duel_rooms")
    .update({ rematch_room_id: created.roomId })
    .eq("id", oldRoom.id);

  return { ok: true, nextRoomId: created.roomId };
}
