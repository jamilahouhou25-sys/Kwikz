/**
 * Kwikz — Script d'initialisation idempotent du catalogue PostgreSQL Supabase
 * Usage :
 *   npm.cmd run seed:supabase
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import mediaManifest from "../src/lib/data/media-manifest.json";
import { CLUB_CATALOG, FORMATIONS, PLAYER_CATALOG, QUIZ_QUESTIONS } from "../src/lib/data/catalog";
import { LEAGUES } from "../src/lib/data/leagues";
import { normalizeGuessInput } from "../src/lib/game-engine/normalize";
import { deterministicUuid } from "../src/lib/utils/uuid";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("Missing Supabase URL or Service Role key in .env.local.");
    process.exit(1);
  }

  const db = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log("1. Seeding 5 leagues...");
  for (let i = 0; i < LEAGUES.length; i++) {
    const l = LEAGUES[i]!;
    const { error } = await db.from("leagues").upsert(
      {
        id: l.id,
        slug: l.id,
        country: l.country,
        name_fr: l.name.fr,
        name_en: l.name.en,
        name_ar: l.name.ar,
        sort_order: i + 1,
        status: "published",
      },
      { onConflict: "id" }
    );
    if (error) throw new Error(`League upsert error: ${error.message}`);
  }

  console.log(`2. Seeding ${CLUB_CATALOG.length} clubs & crest media_assets...`);
  const clubsMeta = mediaManifest.clubs as Record<
    string,
    {
      slug: string;
      crestPath: string;
      sourceUrl: string;
      author: string;
      licenseCode: string;
      licenseUrl: string;
      attributionText: string;
    }
  >;

  const clubUuidBySeedId = new Map<string, string>();
  for (const c of CLUB_CATALOG) {
    const meta = clubsMeta[c.id];
    if (!meta) continue;
    const mediaId = deterministicUuid("media-club", c.slug);
    const clubUuid = deterministicUuid("club", c.slug);
    clubUuidBySeedId.set(c.id, clubUuid);

    const { error: mErr } = await db.from("media_assets").upsert(
      {
        id: mediaId,
        slug: `club-${c.slug}`,
        asset_kind: "club_crest",
        public_path: c.crestPath,
        source_url: meta.sourceUrl,
        author: meta.author,
        license_code: meta.licenseCode,
        license_url: meta.licenseUrl,
        attribution_text: meta.attributionText,
        mime_type: "image/png",
        width: 240,
        height: 240,
        byte_size: 4096,
        status: "published",
      },
      { onConflict: "slug" }
    );
    if (mErr) throw new Error(`Club media upsert error: ${mErr.message}`);

    const { error: cErr } = await db.from("clubs").upsert(
      {
        id: clubUuid,
        slug: c.slug,
        name_fr: c.name.fr,
        name_en: c.name.en,
        name_ar: c.name.ar,
        league_id: c.leagueId,
        country: c.country,
        period_label: c.periodLabel,
        crest_asset_id: mediaId,
        source_ref: meta.sourceUrl,
        status: "published",
      },
      { onConflict: "slug" }
    );
    if (cErr) throw new Error(`Club upsert error: ${cErr.message}`);
  }

  console.log(`3. Seeding ${PLAYER_CATALOG.length} players, cards, aliases, clues & club paths...`);
  const playersMeta = mediaManifest.players as Record<
    string,
    {
      sourceUrl: string;
      author: string;
      licenseCode: string;
      licenseUrl: string;
      attributionText: string;
    }
  >;

  for (const p of PLAYER_CATALOG) {
    const meta = playersMeta[p.slug];
    const clubUuid = clubUuidBySeedId.get(p.clubId);
    if (!meta || !clubUuid) continue;

    const mediaId = deterministicUuid("media-player", p.slug);
    const { error: pmErr } = await db.from("media_assets").upsert(
      {
        id: mediaId,
        slug: `player-${p.slug}`,
        asset_kind: "player_photo",
        public_path: p.photoPath,
        blur_heavy_path: p.photoBlurHeavyPath,
        blur_medium_path: p.photoBlurMediumPath,
        blur_light_path: p.photoBlurLightPath,
        clear_path: p.photoClearMysteryPath,
        opaque_hash: p.opaqueMysteryHash,
        source_url: meta.sourceUrl,
        author: meta.author,
        license_code: meta.licenseCode,
        license_url: meta.licenseUrl,
        attribution_text: meta.attributionText,
        mime_type: "image/webp",
        width: 400,
        height: 480,
        byte_size: 16384,
        status: "published",
      },
      { onConflict: "slug" }
    );
    if (pmErr) throw new Error(`Player media upsert error (${p.slug}): ${pmErr.message}`);

    const { error: plErr } = await db.from("players").upsert(
      {
        id: p.playerId,
        slug: p.slug,
        canonical_name_fr: p.name.fr,
        canonical_name_en: p.name.en,
        canonical_name_ar: p.name.ar,
        nationality_fr: p.nationality.fr,
        nationality_en: p.nationality.en,
        nationality_ar: p.nationality.ar,
        is_legend: p.isLegend,
        guess_difficulty: p.guessDifficulty,
        primary_position: p.primaryPosition,
        reference_note: p.ratingNotes,
        status: "published",
      },
      { onConflict: "slug" }
    );
    if (plErr) throw new Error(`Player upsert error (${p.slug}): ${plErr.message}`);

    // Aliases (deduplicated after normalization)
    const seenNorm = new Set<string>();
    const aliasRows: Array<{
      player_id: string;
      alias_raw: string;
      alias_normalized: string;
      locale: string;
    }> = [];
    for (const rawAlias of [...p.aliases, p.name.fr, p.name.en, p.name.ar]) {
      const norm = normalizeGuessInput(rawAlias);
      if (!norm || seenNorm.has(norm)) continue;
      seenNorm.add(norm);
      aliasRows.push({
        player_id: p.playerId,
        alias_raw: rawAlias,
        alias_normalized: norm,
        locale: "all",
      });
    }
    if (aliasRows.length > 0) {
      await db
        .from("player_aliases")
        .upsert(aliasRows, { onConflict: "player_id,alias_normalized" });
    }

    // Club history
    const histRows = p.clubHistory.map((h, idx) => ({
      player_id: p.playerId,
      club_name_fr: h.clubName.fr,
      club_name_en: h.clubName.en,
      club_name_ar: h.clubName.ar,
      sort_order: idx + 1,
      period_label: h.periodLabel,
      spell_type: h.spellType,
    }));
    if (histRows.length > 0) {
      await db
        .from("player_club_history")
        .upsert(histRows, { onConflict: "player_id,sort_order" });
    }

    // 3 clues
    const clueRows = p.clues.map((c, idx) => ({
      player_id: p.playerId,
      clue_order: idx + 1,
      difficulty: Math.min(5, Math.max(1, p.guessDifficulty)),
      text_fr: c.fr,
      text_en: c.en,
      text_ar: c.ar,
    }));
    await db.from("player_clues").upsert(clueRows, { onConflict: "player_id,clue_order" });

    // Card
    await db.from("player_cards").upsert(
      {
        id: p.cardId,
        player_id: p.playerId,
        club_id: clubUuid,
        photo_asset_id: mediaId,
        season_label: p.seasonLabel,
        rating: p.rating,
        rating_source: p.ratingSource,
        rating_method: p.ratingMethod,
        rating_notes: p.ratingNotes,
        compatible_positions: p.compatiblePositions,
        is_mystery_eligible: p.isMysteryEligible,
        is_draft_eligible: p.isDraftEligible,
        status: "published",
      },
      { onConflict: "id" }
    );
  }

  console.log(`4. Seeding ${FORMATIONS.length} formations & slots...`);
  for (let i = 0; i < FORMATIONS.length; i++) {
    const f = FORMATIONS[i]!;
    await db.from("formations").upsert(
      {
        id: f.id,
        code: f.code,
        name_fr: f.name.fr,
        name_en: f.name.en,
        name_ar: f.name.ar,
        is_active: true,
        sort_order: i + 1,
      },
      { onConflict: "id" }
    );

    await db.from("formation_slots").upsert(
      f.slots.map((s) => ({
        formation_id: f.id,
        slot_index: s.slotIndex,
        slot_code: s.slotCode,
        label_fr: s.label.fr,
        label_en: s.label.en,
        label_ar: s.label.ar,
        x_percent: s.xPercent,
        y_percent: s.yPercent,
        compatible_positions: s.compatiblePositions,
      })),
      { onConflict: "formation_id,slot_index" }
    );
  }

  console.log(`5. Seeding ${QUIZ_QUESTIONS.length} quiz questions (FR/EN/AR)...`);
  for (const q of QUIZ_QUESTIONS) {
    await db.from("quiz_questions").upsert(
      {
        id: q.id,
        slug: q.slug ?? null,
        league_id: q.leagueId,
        theme: q.theme,
        difficulty: q.difficulty,
        source_ref: q.sourceRef,
        status: "published",
      },
      { onConflict: "id" }
    );

    await db.from("quiz_question_translations").upsert(
      (["fr", "en", "ar"] as const).map((loc) => ({
        question_id: q.id,
        locale: loc,
        prompt_text: q.prompt[loc],
        explanation_text: q.explanation[loc],
      })),
      { onConflict: "question_id,locale" }
    );

    for (const o of q.options) {
      await db.from("quiz_options").upsert(
        {
          id: o.id,
          question_id: q.id,
          option_order: o.order,
          is_correct: o.isCorrect,
        },
        { onConflict: "question_id,option_order" }
      );

      await db.from("quiz_option_translations").upsert(
        (["fr", "en", "ar"] as const).map((loc) => ({
          option_id: o.id,
          locale: loc,
          option_text: o.text[loc],
        })),
        { onConflict: "option_id,locale" }
      );
    }
  }

  console.log("SUCCESS: Supabase PostgreSQL catalog fully seeded and published!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
