import type { Locale } from "@/i18n/types";
import { formatTeamRating } from "@/lib/game-engine/draft";
import type { FormationDefinition, PlayerCardItem } from "@/lib/game-engine/types";

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export interface ExportDraftParams {
  formation: FormationDefinition;
  picks: Record<number, PlayerCardItem>;
  captainSlotIndex: number;
  exactRating: number;
  locale: Locale;
  captainBadgeText: string;
  teamRatingLabel: string;
  creditsNote: string;
}

/**
 * Generates an HD 1200x1500 PNG image of the completed Dream XI pitch:
 * - Strict #0B1640 / #FFFFFF / #3DDC97 palette
 * - Official cropped Kwikz logo on white support
 * - All 11 starters with authentic portraits, club crests, ratings, captain badge
 * - Multilingual & Arabic RTL font support via document.fonts.ready
 */
export async function exportDreamXIPng(params: ExportDraftParams): Promise<Blob> {
  if (typeof document !== "undefined" && document.fonts) {
    await document.fonts.ready;
  }

  const W = 1200;
  const H = 1500;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  // 1. Night-stadium background (#0B1640) + subtle radial floodlight gradient
  ctx.fillStyle = "#0B1640";
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createRadialGradient(W / 2, 320, 60, W / 2, 680, 760);
  grad.addColorStop(0, "rgba(255,255,255,0.08)");
  grad.addColorStop(1, "rgba(11,22,64,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 2. Top Header bar with official cropped Kwikz logo on white pill + rating scoreboard
  drawRoundedRect(ctx, 48, 36, 224, 96, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();

  try {
    const logoImg = await loadImage("/brand/kwikz-logo.jpeg");
    // Exact display crop box x=67..465, y=177..335 (398x158)
    ctx.drawImage(logoImg, 67, 177, 398, 158, 60, 46, 200, 79);
  } catch {
    ctx.fillStyle = "#0B1640";
    ctx.font = "800 32px sans-serif";
    ctx.fillText("KWIKZ", 88, 96);
  }

  // Formation + Scoreboard pill on top right
  const ratingFormatted = formatTeamRating(params.exactRating, params.locale);
  ctx.direction = params.locale === "ar" ? "rtl" : "ltr";
  ctx.textAlign = "right";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = '700 28px "Plus Jakarta Sans", "Cairo", sans-serif';
  ctx.fillText(params.formation.name[params.locale], W - 56, 72);

  drawRoundedRect(ctx, W - 300, 86, 244, 46, 12);
  ctx.fillStyle = "#3DDC97";
  ctx.fill();
  ctx.fillStyle = "#0B1640";
  ctx.textAlign = "center";
  ctx.font = '800 24px "Plus Jakarta Sans", "Cairo", sans-serif';
  ctx.fillText(
    `${params.teamRatingLabel}: ${ratingFormatted} / 99`,
    W - 178,
    117
  );

  // 3. Tactical Pitch lines
  const pitchX = 56;
  const pitchY = 160;
  const pitchW = W - 112;
  const pitchH = 1245;

  ctx.strokeStyle = "rgba(255,255,255,0.34)";
  ctx.lineWidth = 4;
  ctx.strokeRect(pitchX, pitchY, pitchW, pitchH);
  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(pitchX, pitchY + pitchH / 2);
  ctx.lineTo(pitchX + pitchW, pitchY + pitchH / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(pitchX + pitchW / 2, pitchY + pitchH / 2, 118, 0, Math.PI * 2);
  ctx.stroke();

  // Top & Bottom Penalty Boxes
  ctx.strokeRect(pitchX + pitchW * 0.25, pitchY, pitchW * 0.5, 175);
  ctx.strokeRect(pitchX + pitchW * 0.25, pitchY + pitchH - 175, pitchW * 0.5, 175);

  // 4. Preload all 11 player photos & crests
  const loadedEntries = await Promise.all(
    params.formation.slots.map(async (slot) => {
      const card = params.picks[slot.slotIndex];
      if (!card) return null;
      const [photo, crest] = await Promise.all([
        loadImage(card.photoPath).catch(() => null),
        loadImage(card.crestPath).catch(() => null),
      ]);
      return { slot, card, photo, crest };
    })
  );

  // 5. Render each starter card on pitch
  const cardW = 176;
  const cardH = 204;

  for (const item of loadedEntries) {
    if (!item) continue;
    const { slot, card, photo, crest } = item;
    const cx = pitchX + (slot.xPercent / 100) * pitchW;
    const cy = pitchY + (slot.yPercent / 100) * pitchH;
    const x = Math.round(cx - cardW / 2);
    const y = Math.round(cy - cardH / 2);
    const isCaptain = slot.slotIndex === params.captainSlotIndex;

    // Card shell
    drawRoundedRect(ctx, x, y, cardW, cardH, 16);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.lineWidth = isCaptain ? 5 : 2;
    ctx.strokeStyle = isCaptain ? "#3DDC97" : "rgba(11,22,64,0.22)";
    ctx.stroke();

    // Captain ribbon
    if (isCaptain) {
      drawRoundedRect(ctx, x + cardW / 2 - 36, y - 14, 72, 24, 12);
      ctx.fillStyle = "#3DDC97";
      ctx.fill();
      ctx.fillStyle = "#0B1640";
      ctx.textAlign = "center";
      ctx.font = '800 13px "Plus Jakarta Sans", "Cairo", sans-serif';
      ctx.fillText(params.captainBadgeText, x + cardW / 2, y + 3);
    }

    // Top row: rating + position + crest
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = "#0B1640";
    ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(String(card.rating), x + 12, y + 32);

    drawRoundedRect(ctx, x + 12, y + 38, 42, 20, 6);
    ctx.fillStyle = "#0B1640";
    ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(card.primaryPosition, x + 33, y + 52);

    if (crest) {
      ctx.drawImage(crest, x + cardW - 44, y + 12, 32, 32);
    }

    // Player portrait
    if (photo) {
      ctx.save();
      drawRoundedRect(ctx, x + 18, y + 62, cardW - 36, 102, 10);
      ctx.clip();
      ctx.drawImage(photo, x + 18, y + 62, cardW - 36, 102);
      ctx.restore();
    }

    // Player name (supports Arabic RTL cleanly)
    const displayName = card.name[params.locale];
    ctx.direction = params.locale === "ar" ? "rtl" : "ltr";
    ctx.fillStyle = "#0B1640";
    ctx.textAlign = "center";
    ctx.font = '800 15px "Plus Jakarta Sans", "Cairo", sans-serif';
    const maxW = cardW - 16;
    let label = displayName;
    while (ctx.measureText(label).width > maxW && label.length > 4) {
      label = `${label.slice(0, -2)}…`;
    }
    ctx.fillText(label, x + cardW / 2, y + cardH - 14);
  }

  // 6. Bottom attribution bar (media credits, zero private data)
  ctx.direction = params.locale === "ar" ? "rtl" : "ltr";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = '600 16px "Plus Jakarta Sans", "Cairo", sans-serif';
  ctx.fillText(params.creditsNote, W / 2, H - 30);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("PNG blob creation failed"));
        else resolve(blob);
      },
      "image/png",
      1
    );
  });
}
