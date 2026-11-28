import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceRoleClient, isServiceRoleConfigured } from "@/lib/supabase/admin";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { leagueFilterSchema, quizLengthSchema, quizThemeFilterSchema } from "@/lib/validation/schemas";

const categorySchema = z.enum([
  "guess-clues",
  "guess-clubs",
  "guess-photo",
  "draft",
  "quiz",
  "duel",
]);
const periodSchema = z.enum(["all", "7d"]);

interface PublicLeaderboardRow {
  result_id: string;
  user_id: string;
  username_display: string;
  avatar_id: string;
  public_draft_opt_in: boolean;
  mode: string;
  submode: string | null;
  league_filter: string | null;
  theme_filter: string | null;
  question_count: number | null;
  score_numeric: number;
  max_score: number;
  outcome: string | null;
  public_metadata: Record<string, unknown>;
  completed_at: string;
}

export interface RankedLeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarId: string;
  scoreNumeric: number;
  maxScore: number;
  completedAt: string;
  wins?: number;
  matches?: number;
  draftPreview?: {
    formationId: string;
    formationCode: string;
    exactRating: number;
    captainSlotIndex: number;
    picks: Array<{ slotIndex: number; cardId: string }>;
  } | null;
  formationCode?: string | null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const category = categorySchema.safeParse(url.searchParams.get("category") ?? "guess-clues");
  const period = periodSchema.safeParse(url.searchParams.get("period") ?? "all");
  const league = leagueFilterSchema.safeParse(url.searchParams.get("leagueFilter") ?? "all");
  const theme = quizThemeFilterSchema.safeParse(url.searchParams.get("themeFilter") ?? "mixed");
  const lenNum = Number(url.searchParams.get("length") ?? 10);
  const length = quizLengthSchema.safeParse(lenNum);
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? 25) || 25));

  const catVal = category.success ? category.data : "guess-clues";
  const periodVal = period.success ? period.data : "all";

  let viewerUserId: string | null = null;
  if (isSupabaseServerConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data } = await supabase.auth.getUser();
      viewerUserId = data.user?.id ?? null;
    } catch {
      viewerUserId = null;
    }
  }

  if (!isServiceRoleConfigured()) {
    return NextResponse.json({
      entries: [],
      totalPlayers: 0,
      personalEntry: null,
      utcNow: new Date().toISOString(),
    });
  }

  const db = createServiceRoleClient();
  let query = db
    .from("public_leaderboard_entries")
    .select(
      "result_id, user_id, username_display, avatar_id, public_draft_opt_in, mode, submode, league_filter, theme_filter, question_count, score_numeric, max_score, outcome, public_metadata, completed_at"
    );

  if (periodVal === "7d") {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    query = query.gte("completed_at", since);
  }

  if (catVal.startsWith("guess-")) {
    const sub = catVal.replace("guess-", "");
    query = query.eq("mode", "guess").eq("submode", sub);
  } else if (catVal === "draft") {
    query = query.eq("mode", "draft");
  } else if (catVal === "quiz") {
    query = query
      .eq("mode", "quiz")
      .eq("league_filter", league.success ? league.data : "all")
      .eq("theme_filter", theme.success ? theme.data : "mixed")
      .eq("question_count", length.success ? length.data : 10);
  } else if (catVal === "duel") {
    query = query.eq("mode", "duel");
  }

  const { data: rawRows, error } = await query
    .order("completed_at", { ascending: true })
    .limit(2000);

  if (error || !rawRows) {
    return NextResponse.json({
      entries: [],
      totalPlayers: 0,
      personalEntry: null,
      utcNow: new Date().toISOString(),
    });
  }

  const rows = rawRows as unknown as PublicLeaderboardRow[];
  const ranked: RankedLeaderboardEntry[] = [];

  if (catVal === "duel") {
    const byUser = new Map<
      string,
      {
        userId: string;
        username: string;
        avatarId: string;
        wins: number;
        matches: number;
        totalCorrect: number;
        firstWinOrMatchAt: string;
      }
    >();

    for (const r of rows) {
      const cur = byUser.get(r.user_id) ?? {
        userId: r.user_id,
        username: r.username_display,
        avatarId: r.avatar_id,
        wins: 0,
        matches: 0,
        totalCorrect: 0,
        firstWinOrMatchAt: r.completed_at,
      };
      cur.matches += 1;
      cur.totalCorrect += Number(r.score_numeric);
      if (r.outcome === "win") cur.wins += 1;
      if (r.completed_at < cur.firstWinOrMatchAt) {
        cur.firstWinOrMatchAt = r.completed_at;
      }
      byUser.set(r.user_id, cur);
    }

    const sorted = Array.from(byUser.values()).sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      const wrA = a.matches > 0 ? a.wins / a.matches : 0;
      const wrB = b.matches > 0 ? b.wins / b.matches : 0;
      if (Math.abs(wrB - wrA) > 1e-9) return wrB - wrA;
      if (b.totalCorrect !== a.totalCorrect) return b.totalCorrect - a.totalCorrect;
      return a.firstWinOrMatchAt.localeCompare(b.firstWinOrMatchAt);
    });

    sorted.forEach((item, idx) => {
      const prev = idx > 0 ? sorted[idx - 1]! : null;
      const isTie =
        prev !== null &&
        prev.wins === item.wins &&
        Math.abs(
          (prev.matches > 0 ? prev.wins / prev.matches : 0) -
            (item.matches > 0 ? item.wins / item.matches : 0)
        ) <= 1e-9;

      ranked.push({
        rank: isTie && ranked[idx - 1] ? ranked[idx - 1]!.rank : idx + 1,
        userId: item.userId,
        username: item.username,
        avatarId: item.avatarId,
        scoreNumeric: item.wins,
        maxScore: item.matches,
        wins: item.wins,
        matches: item.matches,
        completedAt: item.firstWinOrMatchAt,
      });
    });
  } else {
    // Best single score per user in this category & period
    const bestByUser = new Map<string, PublicLeaderboardRow>();
    for (const r of rows) {
      const score = Number(r.score_numeric);
      const prev = bestByUser.get(r.user_id);
      if (
        !prev ||
        score > Number(prev.score_numeric) ||
        (score === Number(prev.score_numeric) &&
          (r.completed_at < prev.completed_at ||
            (r.completed_at === prev.completed_at && r.result_id < prev.result_id)))
      ) {
        bestByUser.set(r.user_id, r);
      }
    }

    const sorted = Array.from(bestByUser.values()).sort((a, b) => {
      const diff = Number(b.score_numeric) - Number(a.score_numeric);
      if (Math.abs(diff) > 1e-9) return diff;
      const dateCmp = a.completed_at.localeCompare(b.completed_at);
      if (dateCmp !== 0) return dateCmp;
      return a.result_id.localeCompare(b.result_id);
    });

    sorted.forEach((row, idx) => {
      const score = Number(row.score_numeric);
      const prev = idx > 0 ? sorted[idx - 1]! : null;
      const isTie = prev !== null && Math.abs(Number(prev.score_numeric) - score) <= 1e-9;

      let draftPreview: RankedLeaderboardEntry["draftPreview"] = null;
      const meta = row.public_metadata ?? {};
      if (
        row.mode === "draft" &&
        row.public_draft_opt_in &&
        typeof meta.formationId === "string" &&
        typeof meta.formationCode === "string" &&
        Array.isArray(meta.picks)
      ) {
        draftPreview = {
          formationId: meta.formationId,
          formationCode: meta.formationCode,
          exactRating: Number(meta.exactRating ?? score),
          captainSlotIndex: Number(meta.captainSlotIndex ?? 1),
          picks: (meta.picks as Array<{ slotIndex: number; cardId: string }>).map((p) => ({
            slotIndex: Number(p.slotIndex),
            cardId: String(p.cardId),
          })),
        };
      }

      ranked.push({
        rank: isTie && ranked[idx - 1] ? ranked[idx - 1]!.rank : idx + 1,
        userId: row.user_id,
        username: row.username_display,
        avatarId: row.avatar_id,
        scoreNumeric: score,
        maxScore: Number(row.max_score),
        completedAt: row.completed_at,
        formationCode:
          typeof meta.formationCode === "string" ? meta.formationCode : null,
        draftPreview,
      });
    });
  }

  const pageSlice = ranked.slice(offset, offset + limit);
  const personalEntry = viewerUserId
    ? ranked.find((e) => e.userId === viewerUserId) ?? null
    : null;

  return NextResponse.json(
    {
      entries: pageSlice,
      totalPlayers: ranked.length,
      hasMore: offset + limit < ranked.length,
      personalEntry,
      utcNow: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "public, max-age=15, s-maxage=15" } }
  );
}
