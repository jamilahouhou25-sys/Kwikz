import type { ClubCatalogItem, PlayerCardItem } from "@/lib/game-engine/types";
import { deterministicUuid } from "@/lib/utils/uuid";
import { CLUB_SEEDS } from "./clubs";
import { FORMATIONS } from "./formations";
import mediaManifest from "./media-manifest.json";
import { PLAYERS_GK_DEF } from "./players-def-gk";
import { PLAYERS_MID_ATT } from "./players-mid-att";
import { QUIZ_QUESTIONS } from "./quiz";

interface ClubManifestEntry {
  slug: string;
  crestPath: string;
  sourceUrl: string;
  fileTitle: string;
  author: string;
  licenseCode: string;
  licenseUrl: string;
  attributionText: string;
}

interface PlayerManifestEntry {
  slug: string;
  photoPath: string;
  opaqueMysteryHash: string;
  photoBlurHeavyPath: string;
  photoBlurMediumPath: string;
  photoBlurLightPath: string;
  photoClearMysteryPath: string;
  sourceUrl: string;
  fileTitle: string;
  author: string;
  licenseCode: string;
  licenseUrl: string;
  attributionText: string;
}

const clubManifest = mediaManifest.clubs as Record<string, ClubManifestEntry>;
const playerManifest = mediaManifest.players as Record<string, PlayerManifestEntry>;

export const CLUB_CATALOG: ClubCatalogItem[] = CLUB_SEEDS.flatMap((club) => {
  const media = clubManifest[club.id];
  if (!media) return [];
  return [
    {
      id: club.id,
      slug: club.slug,
      name: club.name,
      leagueId: club.leagueId,
      country: club.country,
      periodLabel: club.periodLabel,
      crestPath: media.crestPath,
      crestAttribution: media.attributionText,
      crestSourceUrl: media.sourceUrl,
      crestLicense: media.licenseCode,
    },
  ];
});

const clubsById = new Map(CLUB_CATALOG.map((c) => [c.id, c]));

const ALL_PLAYER_SEEDS = [...PLAYERS_GK_DEF, ...PLAYERS_MID_ATT];

export const PLAYER_CATALOG: PlayerCardItem[] = ALL_PLAYER_SEEDS.flatMap((seed) => {
  const media = playerManifest[seed.slug];
  const club = clubsById.get(seed.clubId);
  if (!media || !club) {
    return [];
  }
  return [
    {
      cardId: deterministicUuid("card", seed.slug),
      playerId: deterministicUuid("player", seed.slug),
      slug: seed.slug,
      name: seed.name,
      nationality: seed.nationality,
      isLegend: seed.isLegend,
      guessDifficulty: seed.guessDifficulty,
      primaryPosition: seed.primaryPosition,
      compatiblePositions: seed.compatiblePositions,
      clubId: club.id,
      clubName: club.name,
      crestPath: club.crestPath,
      crestAttribution: club.crestAttribution,
      photoPath: media.photoPath,
      opaqueMysteryHash: media.opaqueMysteryHash,
      photoBlurHeavyPath: media.photoBlurHeavyPath,
      photoBlurMediumPath: media.photoBlurMediumPath,
      photoBlurLightPath: media.photoBlurLightPath,
      photoClearMysteryPath: media.photoClearMysteryPath,
      photoAttribution: media.attributionText,
      photoSourceUrl: media.sourceUrl,
      photoLicense: media.licenseCode,
      seasonLabel: seed.seasonLabel,
      rating: seed.rating,
      ratingSource: seed.ratingSource,
      ratingMethod: seed.ratingMethod,
      ratingNotes: seed.ratingNotes,
      isMysteryEligible: seed.isMysteryEligible,
      isDraftEligible: true,
      aliases: seed.aliases,
      clues: seed.clues,
      clubHistory: seed.clubHistory,
    },
  ];
});

export function getPlayerCatalogById(playerId: string): PlayerCardItem | undefined {
  return PLAYER_CATALOG.find((p) => p.playerId === playerId);
}

export function getCardCatalogById(cardId: string): PlayerCardItem | undefined {
  return PLAYER_CATALOG.find((p) => p.cardId === cardId);
}

export { FORMATIONS, QUIZ_QUESTIONS };
