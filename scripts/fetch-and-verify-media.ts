import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { CLUB_SEEDS } from "../src/lib/data/clubs";
import { PLAYERS_GK_DEF } from "../src/lib/data/players-def-gk";
import { PLAYERS_MID_ATT } from "../src/lib/data/players-mid-att";

const USER_AGENT =
  "KwikzPortfolioApp/1.0 (https://github.com/kwikz; non-commercial-football-portfolio)";

const ALLOWED_LICENSES = [
  "public domain",
  "cc0",
  "cc by",
  "cc-by",
  "cc by-sa",
  "cc-by-sa",
];

function isAllowedLicense(lic: string | undefined): boolean {
  if (!lic) return false;
  const lower = lic.toLowerCase();
  return ALLOWED_LICENSES.some((allowed) => lower.includes(allowed));
}

function stripHtml(raw: string | undefined): string {
  if (!raw) return "Wikimedia Commons contributor";
  return raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

interface CommonsImageInfo {
  title: string;
  url: string;
  descriptionurl: string;
  mime: string;
  licenseShort: string;
  licenseUrl: string;
  author: string;
}

async function fetchJsonWithRetry<T>(url: string, retries = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
  }
  throw lastErr;
}

async function resolveCommonsFile(fileTitle: string): Promise<CommonsImageInfo | null> {
  const normalizedTitle = fileTitle.startsWith("File:") ? fileTitle : `File:${fileTitle}`;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    normalizedTitle
  )}&prop=imageinfo&iiprop=url|mime|extmetadata&format=json`;
  const data = await fetchJsonWithRetry<{
    query?: { pages?: Record<string, { missing?: boolean; title?: string; imageinfo?: Array<{ url: string; descriptionurl: string; mime: string; extmetadata?: Record<string, { value?: string }> }> }> };
  }>(url);

  const page = Object.values(data.query?.pages ?? {})[0];
  if (!page || page.missing || !page.imageinfo?.[0]) {
    return null;
  }
  const ii = page.imageinfo[0];
  const meta = ii.extmetadata ?? {};
  const licenseShort = stripHtml(meta.LicenseShortName?.value);
  if (!isAllowedLicense(licenseShort)) {
    return null;
  }
  return {
    title: page.title ?? normalizedTitle,
    url: ii.url,
    descriptionurl: ii.descriptionurl,
    mime: ii.mime,
    licenseShort,
    licenseUrl:
      meta.LicenseUrl?.value ?? "https://commons.wikimedia.org/wiki/Commons:Licensing",
    author: stripHtml(meta.Artist?.value ?? meta.Credit?.value),
  };
}

function isPortraitFilenameSafe(title: string): boolean {
  const low = title.toLowerCase();
  return !/(signature|autograph|flag|logo|shirt|jersey|kit|badge|crest|stadium|trophy)/.test(low);
}

async function resolvePlayerCommonsPhoto(
  wikiTitle: string,
  playerName: string
): Promise<CommonsImageInfo | null> {
  // 1. Try Wikipedia pageimage first (exact verified player portrait)
  const wpUrl = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    wikiTitle
  )}&prop=pageimages&piprop=name|original&format=json`;
  const wpData = await fetchJsonWithRetry<{
    query?: { pages?: Record<string, { pageimage?: string }> };
  }>(wpUrl);
  const page = Object.values(wpData.query?.pages ?? {})[0];
  if (page?.pageimage && isPortraitFilenameSafe(page.pageimage)) {
    const info = await resolveCommonsFile(page.pageimage);
    if (info && info.mime.startsWith("image/") && !info.mime.includes("svg")) {
      return info;
    }
  }

  // 2. Fallback: search Wikimedia Commons directly for the player's name
  const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
    `${playerName} football`
  )}&gsrlimit=6&prop=imageinfo&iiprop=url|mime|extmetadata&format=json`;
  const searchData = await fetchJsonWithRetry<{
    query?: {
      pages?: Record<
        string,
        {
          title: string;
          imageinfo?: Array<{
            url: string;
            descriptionurl: string;
            mime: string;
            extmetadata?: Record<string, { value?: string }>;
          }>;
        }
      >;
    };
  }>(searchUrl);

  const candidates = Object.values(searchData.query?.pages ?? {});
  for (const cand of candidates) {
    const ii = cand.imageinfo?.[0];
    if (!ii) continue;
    if (!ii.mime.startsWith("image/") || ii.mime.includes("svg") || ii.mime.includes("gif")) {
      continue;
    }
    if (!isPortraitFilenameSafe(cand.title)) continue;
    const meta = ii.extmetadata ?? {};
    const licenseShort = stripHtml(meta.LicenseShortName?.value);
    if (!isAllowedLicense(licenseShort)) continue;
    return {
      title: cand.title,
      url: ii.url,
      descriptionurl: ii.descriptionurl,
      mime: ii.mime,
      licenseShort,
      licenseUrl:
        meta.LicenseUrl?.value ?? "https://commons.wikimedia.org/wiki/Commons:Licensing",
      author: stripHtml(meta.Artist?.value ?? meta.Credit?.value),
    };
  }
  return null;
}

async function downloadBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`Download failed ${res.status}: ${url}`);
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

async function main() {
  const root = process.cwd();
  const clubsDir = path.join(root, "public", "media", "clubs");
  const playersDir = path.join(root, "public", "media", "players");
  const privateMysteryDir = path.join(root, "private-media", "mystery");
  const guestMysteryDir = path.join(root, "public", "media", "mystery-guest");

  await Promise.all([
    fs.mkdir(clubsDir, { recursive: true }),
    fs.mkdir(playersDir, { recursive: true }),
    fs.mkdir(privateMysteryDir, { recursive: true }),
    fs.mkdir(guestMysteryDir, { recursive: true }),
  ]);

  const manifest: {
    generatedAt: string;
    clubs: Record<string, unknown>;
    players: Record<string, unknown>;
    missingPlayers: string[];
    missingClubs: string[];
  } = {
    generatedAt: new Date().toISOString(),
    clubs: {},
    players: {},
    missingPlayers: [],
    missingClubs: [],
  };

  console.log(`Verifying and rasterizing ${CLUB_SEEDS.length} club crests...`);
  for (const club of CLUB_SEEDS) {
    try {
      const info = await resolveCommonsFile(club.commonsFileTitle);
      if (!info) {
        console.warn(`MISSING/UNLICENSED CLUB: ${club.slug}`);
        manifest.missingClubs.push(club.slug);
        continue;
      }
      const rawBuf = await downloadBuffer(info.url);
      const outPng = path.join(clubsDir, `${club.slug}.png`);
      const processed = await sharp(rawBuf, { density: 240 })
        .resize(160, 160, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
      await fs.writeFile(outPng, processed);

      manifest.clubs[club.id] = {
        slug: club.slug,
        crestPath: `/media/clubs/${club.slug}.png`,
        sourceUrl: info.descriptionurl,
        fileTitle: info.title,
        author: info.author,
        licenseCode: info.licenseShort,
        licenseUrl: info.licenseUrl,
        attributionText: `${info.title.replace("File:", "")} — ${info.author} (${info.licenseShort})`,
        byteSize: processed.byteLength,
      };
    } catch (err) {
      console.error(`Club error ${club.slug}:`, err);
      manifest.missingClubs.push(club.slug);
    }
  }

  const allPlayers = [...PLAYERS_GK_DEF, ...PLAYERS_MID_ATT];
  console.log(`Verifying and optimizing ${allPlayers.length} real player photos...`);

  for (const player of allPlayers) {
    try {
      const info = await resolvePlayerCommonsPhoto(player.wikiTitle, player.name.en);
      if (!info) {
        console.warn(`MISSING/UNLICENSED PLAYER: ${player.slug} (${player.wikiTitle})`);
        manifest.missingPlayers.push(player.slug);
        continue;
      }

      const rawBuf = await downloadBuffer(info.url);
      // Card portrait: 280x340 WebP, EXIF stripped automatically by sharp
      const cardWebp = await sharp(rawBuf)
        .rotate()
        .resize(280, 340, { fit: "cover", position: "top" })
        .webp({ quality: 82 })
        .toBuffer();

      const publicPhotoPath = `/media/players/${player.slug}.webp`;
      await fs.writeFile(path.join(playersDir, `${player.slug}.webp`), cardWebp);

      // Opaque hash so mystery URL never reveals player identity
      const opaqueHash = crypto
        .createHash("sha256")
        .update(`kwikz-mystery-${player.slug}`)
        .digest("hex")
        .slice(0, 16);

      // Head/shoulders upper crop (280x280) to keep jersey crests/names out of mystery frame
      const mysteryBase = sharp(rawBuf)
        .rotate()
        .resize(280, 280, { fit: "cover", position: "north" });

      const [heavyBuf, mediumBuf, lightBuf, clearBuf] = await Promise.all([
        mysteryBase.clone().blur(26).webp({ quality: 75 }).toBuffer(),
        mysteryBase.clone().blur(11).webp({ quality: 78 }).toBuffer(),
        mysteryBase.clone().blur(4.2).webp({ quality: 80 }).toBuffer(),
        mysteryBase.clone().webp({ quality: 84 }).toBuffer(),
      ]);

      await Promise.all([
        fs.writeFile(path.join(privateMysteryDir, `${opaqueHash}-heavy.webp`), heavyBuf),
        fs.writeFile(path.join(privateMysteryDir, `${opaqueHash}-medium.webp`), mediumBuf),
        fs.writeFile(path.join(privateMysteryDir, `${opaqueHash}-light.webp`), lightBuf),
        fs.writeFile(path.join(privateMysteryDir, `${opaqueHash}-clear.webp`), clearBuf),
        fs.writeFile(path.join(guestMysteryDir, `${opaqueHash}-heavy.webp`), heavyBuf),
        fs.writeFile(path.join(guestMysteryDir, `${opaqueHash}-medium.webp`), mediumBuf),
        fs.writeFile(path.join(guestMysteryDir, `${opaqueHash}-light.webp`), lightBuf),
        fs.writeFile(path.join(guestMysteryDir, `${opaqueHash}-clear.webp`), clearBuf),
      ]);

      manifest.players[player.slug] = {
        slug: player.slug,
        photoPath: publicPhotoPath,
        opaqueMysteryHash: opaqueHash,
        photoBlurHeavyPath: `/media/mystery-guest/${opaqueHash}-heavy.webp`,
        photoBlurMediumPath: `/media/mystery-guest/${opaqueHash}-medium.webp`,
        photoBlurLightPath: `/media/mystery-guest/${opaqueHash}-light.webp`,
        photoClearMysteryPath: `/media/mystery-guest/${opaqueHash}-clear.webp`,
        sourceUrl: info.descriptionurl,
        fileTitle: info.title,
        author: info.author,
        licenseCode: info.licenseShort,
        licenseUrl: info.licenseUrl,
        attributionText: `${player.name.en} — ${info.author} (${info.licenseShort})`,
        byteSize: cardWebp.byteLength,
      };
      console.log(`OK ${player.slug} [${info.licenseShort}]`);
    } catch (err) {
      console.error(`Player error ${player.slug}:`, err);
      manifest.missingPlayers.push(player.slug);
    }
  }

  await fs.writeFile(
    path.join(root, "src", "lib", "data", "media-manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );

  console.log("Done!", {
    clubsVerified: Object.keys(manifest.clubs).length,
    playersVerified: Object.keys(manifest.players).length,
    missingClubs: manifest.missingClubs,
    missingPlayers: manifest.missingPlayers,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
