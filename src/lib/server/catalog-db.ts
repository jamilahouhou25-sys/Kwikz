import type { LocalizedText } from "@/i18n/types";
import type {
  ClubSpell,
  FormationDefinition,
  LeagueFilter,
  LeagueId,
  PlayerCardItem,
  PositionCode,
  QuizQuestionItem,
  QuizTheme,
  QuizThemeFilter,
} from "@/lib/game-engine/types";
import { createServiceRoleClient } from "@/lib/supabase/admin";

type AdminDb = ReturnType<typeof createServiceRoleClient>;

function toLocalized(fr: string, en: string, ar: string): LocalizedText {
  return { fr, en, ar };
}

const POSTGREST_PAGE = 1000;

/**
 * Fetches every row from a paginated PostgREST query so Supabase's 1,000-row
 * default limit never silently truncates aliases, player cards, or quiz translations.
 */
async function fetchAllPages<T>(
  buildPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += POSTGREST_PAGE) {
    const { data, error } = await buildPage(from, from + POSTGREST_PAGE - 1);
    if (error) {
      throw error;
    }
    const batch = data ?? [];
    all.push(...batch);
    if (batch.length < POSTGREST_PAGE) {
      break;
    }
  }
  return all;
}

async function fetchByIdsChunked<T>(
  ids: string[],
  chunkSize: number,
  runChunk: (chunk: string[]) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  if (ids.length === 0) return [];
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += chunkSize) {
    chunks.push(ids.slice(i, i + chunkSize));
  }
  const results = await Promise.all(
    chunks.map(async (chunk) => {
      const { data, error } = await runChunk(chunk);
      if (error) throw error;
      return data ?? [];
    })
  );
  return results.flat();
}

export async function loadPublishedFormations(db: AdminDb): Promise<FormationDefinition[]> {
  const { data: formations, error: fErr } = await db
    .from("formations")
    .select("id, code, name_fr, name_en, name_ar, sort_order")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (fErr || !formations || formations.length === 0) {
    throw new Error("Published formations catalog unavailable.");
  }

  const { data: slots, error: sErr } = await db
    .from("formation_slots")
    .select(
      "formation_id, slot_index, slot_code, label_fr, label_en, label_ar, x_percent, y_percent, compatible_positions"
    )
    .in(
      "formation_id",
      formations.map((f) => f.id)
    )
    .order("slot_index", { ascending: true });

  if (sErr || !slots) {
    throw new Error("Formation slots catalog unavailable.");
  }

  const slotsByFormation = new Map<string, FormationDefinition["slots"]>();
  for (const s of slots) {
    const arr = slotsByFormation.get(s.formation_id) ?? [];
    arr.push({
      slotIndex: Number(s.slot_index),
      slotCode: s.slot_code as PositionCode,
      label: toLocalized(s.label_fr, s.label_en, s.label_ar),
      xPercent: Number(s.x_percent),
      yPercent: Number(s.y_percent),
      compatiblePositions: (s.compatible_positions ?? []) as PositionCode[],
    });
    slotsByFormation.set(s.formation_id, arr);
  }

  return formations.map((f) => ({
    id: f.id,
    code: f.code,
    name: toLocalized(f.name_fr, f.name_en, f.name_ar),
    slots: slotsByFormation.get(f.id) ?? [],
  }));
}

export async function loadPublishedPlayerCards(db: AdminDb): Promise<PlayerCardItem[]> {
  const [players, cards, clubs, media, aliases, clues, history] = await Promise.all([
    fetchAllPages((from, to) =>
      db
        .from("players")
        .select(
          "id, slug, canonical_name_fr, canonical_name_en, canonical_name_ar, nationality_fr, nationality_en, nationality_ar, is_legend, guess_difficulty, primary_position"
        )
        .eq("status", "published")
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      db
        .from("player_cards")
        .select(
          "id, player_id, club_id, photo_asset_id, season_label, rating, rating_source, rating_method, rating_notes, compatible_positions, is_mystery_eligible, is_draft_eligible"
        )
        .eq("status", "published")
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      db
        .from("clubs")
        .select("id, name_fr, name_en, name_ar, crest_asset_id")
        .eq("status", "published")
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      db
        .from("media_assets")
        .select(
          "id, slug, public_path, blur_heavy_path, blur_medium_path, blur_light_path, clear_path, opaque_hash, source_url, license_code, attribution_text"
        )
        .eq("status", "published")
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      db
        .from("player_aliases")
        .select("player_id, alias_raw")
        .order("id", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      db
        .from("player_clues")
        .select("player_id, clue_order, text_fr, text_en, text_ar")
        .order("clue_order", { ascending: true })
        .range(from, to)
    ),
    fetchAllPages((from, to) =>
      db
        .from("player_club_history")
        .select("player_id, club_name_fr, club_name_en, club_name_ar, period_label, spell_type, sort_order")
        .order("sort_order", { ascending: true })
        .range(from, to)
    ),
  ]);

  if (players.length === 0 || cards.length === 0) {
    throw new Error("Published players catalog unavailable.");
  }

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const clubMap = new Map((clubs ?? []).map((c) => [c.id, c]));
  const mediaMap = new Map((media ?? []).map((m) => [m.id, m]));

  const aliasMap = new Map<string, string[]>();
  for (const a of aliases ?? []) {
    const arr = aliasMap.get(a.player_id) ?? [];
    arr.push(a.alias_raw);
    aliasMap.set(a.player_id, arr);
  }

  const cluesMap = new Map<string, LocalizedText[]>();
  for (const cl of clues ?? []) {
    const arr = cluesMap.get(cl.player_id) ?? [];
    arr.push(toLocalized(cl.text_fr, cl.text_en, cl.text_ar));
    cluesMap.set(cl.player_id, arr);
  }

  const historyMap = new Map<string, ClubSpell[]>();
  for (const h of history ?? []) {
    const arr = historyMap.get(h.player_id) ?? [];
    arr.push({
      clubName: toLocalized(h.club_name_fr, h.club_name_en, h.club_name_ar),
      periodLabel: h.period_label,
      spellType: h.spell_type as ClubSpell["spellType"],
    });
    historyMap.set(h.player_id, arr);
  }

  const items: PlayerCardItem[] = [];
  for (const card of cards) {
    const player = playerMap.get(card.player_id);
    const club = clubMap.get(card.club_id);
    const photoAsset = mediaMap.get(card.photo_asset_id);
    if (!player || !club || !photoAsset) continue;

    const crestAsset = club.crest_asset_id ? mediaMap.get(club.crest_asset_id) : undefined;
    const playerClues = cluesMap.get(player.id) ?? [];
    if (playerClues.length < 3) continue;

    items.push({
      cardId: card.id,
      playerId: player.id,
      slug: player.slug,
      name: toLocalized(
        player.canonical_name_fr,
        player.canonical_name_en,
        player.canonical_name_ar
      ),
      nationality: toLocalized(
        player.nationality_fr,
        player.nationality_en,
        player.nationality_ar
      ),
      isLegend: Boolean(player.is_legend),
      guessDifficulty: Number(player.guess_difficulty),
      primaryPosition: player.primary_position as PositionCode,
      compatiblePositions: (card.compatible_positions ?? []) as PositionCode[],
      clubId: club.id,
      clubName: toLocalized(club.name_fr, club.name_en, club.name_ar),
      crestPath: crestAsset?.public_path ?? "",
      crestAttribution: crestAsset?.attribution_text ?? "",
      photoPath: photoAsset.public_path ?? "",
      opaqueMysteryHash: photoAsset.opaque_hash ?? "",
      photoBlurHeavyPath: photoAsset.blur_heavy_path ?? "",
      photoBlurMediumPath: photoAsset.blur_medium_path ?? "",
      photoBlurLightPath: photoAsset.blur_light_path ?? "",
      photoClearMysteryPath: photoAsset.clear_path ?? "",
      photoAttribution: photoAsset.attribution_text,
      photoSourceUrl: photoAsset.source_url,
      photoLicense: photoAsset.license_code,
      seasonLabel: card.season_label,
      rating: Number(card.rating),
      ratingSource: card.rating_source,
      ratingMethod: card.rating_method as PlayerCardItem["ratingMethod"],
      ratingNotes: card.rating_notes,
      isMysteryEligible: Boolean(card.is_mystery_eligible),
      isDraftEligible: Boolean(card.is_draft_eligible),
      aliases: aliasMap.get(player.id) ?? [player.canonical_name_en],
      clues: [playerClues[0]!, playerClues[1]!, playerClues[2]!],
      clubHistory: historyMap.get(player.id) ?? [],
    });
  }

  return items;
}

export async function loadPublishedQuizPool(
  db: AdminDb,
  filters?: { leagueFilter?: LeagueFilter; themeFilter?: QuizThemeFilter }
): Promise<QuizQuestionItem[]> {
  const questions = await fetchAllPages((from, to) => {
    let query = db
      .from("quiz_questions")
      .select("id, slug, league_id, theme, difficulty, source_ref")
      .eq("status", "published")
      .order("id", { ascending: true })
      .range(from, to);

    if (filters?.leagueFilter && filters.leagueFilter !== "all") {
      query = query.eq("league_id", filters.leagueFilter);
    }
    if (filters?.themeFilter && filters.themeFilter !== "mixed") {
      query = query.eq("theme", filters.themeFilter);
    }
    return query;
  });

  if (questions.length === 0) {
    return [];
  }

  const questionIds = questions.map((q) => q.id);
  const [qTrans, options] = await Promise.all([
    fetchByIdsChunked(questionIds, 120, (chunk) =>
      db
        .from("quiz_question_translations")
        .select("question_id, locale, prompt_text, explanation_text")
        .in("question_id", chunk)
    ),
    fetchByIdsChunked(questionIds, 120, (chunk) =>
      db
        .from("quiz_options")
        .select("id, question_id, option_order, is_correct")
        .in("question_id", chunk)
        .order("option_order", { ascending: true })
    ),
  ]);

  const optionIds = options.map((o) => o.id);
  const oTrans = await fetchByIdsChunked(optionIds, 120, (chunk) =>
    db
      .from("quiz_option_translations")
      .select("option_id, locale, option_text")
      .in("option_id", chunk)
  );

  const qtMap = new Map<string, Record<string, { prompt: string; explanation: string }>>();
  for (const row of qTrans ?? []) {
    const entry = qtMap.get(row.question_id) ?? {};
    entry[row.locale] = { prompt: row.prompt_text, explanation: row.explanation_text };
    qtMap.set(row.question_id, entry);
  }

  const otMap = new Map<string, Record<string, string>>();
  for (const row of oTrans ?? []) {
    const entry = otMap.get(row.option_id) ?? {};
    entry[row.locale] = row.option_text;
    otMap.set(row.option_id, entry);
  }

  const optByQuestion = new Map<string, QuizQuestionItem["options"][number][]>();
  for (const o of options ?? []) {
    const loc = otMap.get(o.id) ?? {};
    if (!loc.fr || !loc.en || !loc.ar) continue;
    const arr = optByQuestion.get(o.question_id) ?? [];
    arr.push({
      id: o.id,
      order: Number(o.option_order),
      text: toLocalized(loc.fr, loc.en, loc.ar),
      isCorrect: Boolean(o.is_correct),
    });
    optByQuestion.set(o.question_id, arr);
  }

  const results: QuizQuestionItem[] = [];
  for (const q of questions) {
    const qt = qtMap.get(q.id);
    const opts = optByQuestion.get(q.id) ?? [];
    if (!qt?.fr || !qt?.en || !qt?.ar || opts.length !== 4) continue;
    results.push({
      id: q.id,
      slug: q.slug ?? undefined,
      leagueId: q.league_id as LeagueId,
      theme: q.theme as QuizTheme,
      difficulty: Number(q.difficulty),
      sourceRef: q.source_ref,
      prompt: toLocalized(qt.fr.prompt, qt.en.prompt, qt.ar.prompt),
      explanation: toLocalized(qt.fr.explanation, qt.en.explanation, qt.ar.explanation),
      options: [opts[0]!, opts[1]!, opts[2]!, opts[3]!],
    });
  }

  return results;
}
