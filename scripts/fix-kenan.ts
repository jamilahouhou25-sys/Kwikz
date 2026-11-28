import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

async function main() {
  const ua = "KwikzPortfolioApp/1.0 (https://github.com/kwikz)";
  const url =
    "https://commons.wikimedia.org/w/api.php?action=query&titles=File:Kenan_Y%C4%B1ld%C4%B1z.jpg&prop=imageinfo&iiprop=url|mime|extmetadata&format=json";
  const r = await fetch(url, { headers: { "User-Agent": ua } });
  const j = (await r.json()) as {
    query: {
      pages: Record<
        string,
        {
          title: string;
          imageinfo: Array<{
            url: string;
            descriptionurl: string;
            extmetadata?: Record<string, { value?: string }>;
          }>;
        }
      >;
    };
  };
  const page = Object.values(j.query.pages)[0];
  if (!page?.imageinfo?.[0]) throw new Error("Missing Kenan Yildiz imageinfo");
  const ii = page.imageinfo[0];
  const imgRes = await fetch(ii.url, { headers: { "User-Agent": ua } });
  const buf = Buffer.from(await imgRes.arrayBuffer());
  const card = await sharp(buf)
    .rotate()
    .resize(280, 340, { fit: "cover", position: "top" })
    .webp({ quality: 82 })
    .toBuffer();
  await fs.writeFile(
    path.join(process.cwd(), "public/media/players/kenan-yildiz.webp"),
    card
  );

  const hash = crypto
    .createHash("sha256")
    .update("kwikz-mystery-kenan-yildiz")
    .digest("hex")
    .slice(0, 16);
  const base = sharp(buf)
    .rotate()
    .resize(280, 280, { fit: "cover", position: "north" });
  const [h, m, l, c] = await Promise.all([
    base.clone().blur(26).webp({ quality: 75 }).toBuffer(),
    base.clone().blur(11).webp({ quality: 78 }).toBuffer(),
    base.clone().blur(4.2).webp({ quality: 80 }).toBuffer(),
    base.clone().webp({ quality: 84 }).toBuffer(),
  ]);
  await Promise.all([
    fs.writeFile(path.join(process.cwd(), "private-media/mystery", `${hash}-heavy.webp`), h),
    fs.writeFile(path.join(process.cwd(), "private-media/mystery", `${hash}-medium.webp`), m),
    fs.writeFile(path.join(process.cwd(), "private-media/mystery", `${hash}-light.webp`), l),
    fs.writeFile(path.join(process.cwd(), "private-media/mystery", `${hash}-clear.webp`), c),
    fs.writeFile(path.join(process.cwd(), "public/media/mystery-guest", `${hash}-heavy.webp`), h),
    fs.writeFile(path.join(process.cwd(), "public/media/mystery-guest", `${hash}-medium.webp`), m),
    fs.writeFile(path.join(process.cwd(), "public/media/mystery-guest", `${hash}-light.webp`), l),
    fs.writeFile(path.join(process.cwd(), "public/media/mystery-guest", `${hash}-clear.webp`), c),
  ]);

  const mfPath = path.join(process.cwd(), "src/lib/data/media-manifest.json");
  const mf = JSON.parse(await fs.readFile(mfPath, "utf8")) as {
    players: Record<string, unknown>;
  };
  const lic = (ii.extmetadata?.LicenseShortName?.value ?? "CC0")
    .replace(/<[^>]+>/g, " ")
    .trim();
  const artist = (ii.extmetadata?.Artist?.value ?? "Wikimedia Commons")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  mf.players["kenan-yildiz"] = {
    slug: "kenan-yildiz",
    photoPath: "/media/players/kenan-yildiz.webp",
    opaqueMysteryHash: hash,
    photoBlurHeavyPath: `/media/mystery-guest/${hash}-heavy.webp`,
    photoBlurMediumPath: `/media/mystery-guest/${hash}-medium.webp`,
    photoBlurLightPath: `/media/mystery-guest/${hash}-light.webp`,
    photoClearMysteryPath: `/media/mystery-guest/${hash}-clear.webp`,
    sourceUrl: ii.descriptionurl,
    fileTitle: page.title,
    author: artist,
    licenseCode: lic,
    licenseUrl:
      ii.extmetadata?.LicenseUrl?.value ??
      "https://creativecommons.org/publicdomain/zero/1.0/",
    attributionText: `Kenan Yıldız — ${artist} (${lic})`,
    byteSize: card.byteLength,
  };
  await fs.writeFile(mfPath, JSON.stringify(mf, null, 2), "utf8");
  console.log("Updated kenan-yildiz:", page.title, lic);
}

main();
