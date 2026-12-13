import { BuddySpecies, IUCN_INFO } from '../models/Buddy';

/**
 * "Share my buddy" (docs/SPECIES_PROPOSAL.md §4): a portrait 1080×1350 card
 * drawn on the member's own device; nothing is uploaded. It shows the photo,
 * the name, the share line and the photo's credit (its licence needs it).
 * No member name: the species is the story.
 *
 * The photo comes from Firebase Storage, so the bucket must allow this site's
 * origin (CORS), or the canvas can't be saved. scripts/set-storage-cors.js.
 */

export const BUDDY_CARD_W = 1080;
export const BUDDY_CARD_H = 1350;
const INK = '#2B2420';
const MUTED = '#6B645F';
const TEAL_TEXT = '#1A7A7F';
const IVORY = '#FAF5EC';
const WARM_WHITE = '#FFFCF6';
const BORDER = '#CAB79E';
const MARIGOLD = '#FFC26F';
const LOGO = 'assets/brand/logos/WIOF-full-logo.png';

const TONE: Record<string, { bg: string; fg: string }> = {
  grave: { bg: '#F6E1DC', fg: '#8A2E1D' },
  warn: { bg: '#FFDAA9', fg: '#805E2C' },
  calm: { bg: '#E1F0EC', fg: TEAL_TEXT },
  unknown: { bg: '#EDE4D3', fg: MUTED }
};

function loadImage(src: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/** Splits text into lines that fit a width. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

/** The largest font size (down to `min`) at which the text fits on `maxLines` lines. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, family: string, start: number, min: number, width: number, maxLines: number): { size: number; lines: string[] } {
  for (let size = start; size >= min; size -= 4) {
    ctx.font = `${family.replace('{size}', String(size))}`;
    const lines = wrap(ctx, text, width);
    if (lines.length <= maxLines) return { size, lines };
  }
  ctx.font = `${family.replace('{size}', String(min))}`;
  return { size: min, lines: wrap(ctx, text, width).slice(0, maxLines) };
}

/** Draws the card. Resolves to a PNG blob. */
export async function buddyShareImage(species: BuddySpecies): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = BUDDY_CARD_W;
  canvas.height = BUDDY_CARD_H;
  const ctx = canvas.getContext('2d')!;
  await document.fonts?.ready;

  // Background: ivory, a soft green hill and a marigold sun behind the portrait.
  ctx.fillStyle = IVORY;
  ctx.fillRect(0, 0, BUDDY_CARD_W, BUDDY_CARD_H);
  const sky = ctx.createLinearGradient(0, 0, 0, 760);
  sky.addColorStop(0, '#E5F3F2');
  sky.addColorStop(1, IVORY);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, BUDDY_CARD_W, 760);
  ctx.fillStyle = '#CFE6C9';
  ctx.beginPath();
  ctx.ellipse(540, 900, 820, 330, 0, Math.PI, 0);
  ctx.fill();
  const sun = ctx.createRadialGradient(540, 470, 40, 540, 470, 420);
  sun.addColorStop(0, 'rgba(255,194,111,0.6)');
  sun.addColorStop(1, 'rgba(255,194,111,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, BUDDY_CARD_W, 900);

  // Kicker.
  ctx.textAlign = 'center';
  ctx.fillStyle = TEAL_TEXT;
  ctx.font = '800 30px "Noto Sans", sans-serif';
  ctx.fillText('MY  WIOF  BUDDY', 540, 110);

  // Portrait.
  const cx = 540, cy = 470, r = 300;
  ctx.save();
  ctx.shadowColor = 'rgba(43,36,32,0.25)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = WARM_WHITE;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const photo = await loadImage(species.photo.card, true);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const scale = Math.max((2 * r) / photo.naturalWidth, (2 * r) / photo.naturalHeight);
  const w = photo.naturalWidth * scale, h = photo.naturalHeight * scale;
  ctx.drawImage(photo, cx - w / 2, cy - h / 2, w, h);
  ctx.restore();

  // Little marigold sparks round the portrait.
  ctx.fillStyle = MARIGOLD;
  for (const [a, d, s] of [[-40, 350, 12], [-150, 360, 9], [200, 352, 11], [20, 365, 7], [130, 358, 8]]) {
    const rad = (a * Math.PI) / 180;
    ctx.beginPath();
    ctx.arc(cx + d * Math.cos(rad), cy + d * Math.sin(rad), s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Name, fitted to two lines at most.
  let y = 870;
  ctx.fillStyle = INK;
  const name = fitFont(ctx, species.commonName, '700 {size}px Aleo, serif', 84, 52, 920, 2);
  ctx.font = `700 ${name.size}px Aleo, serif`;
  for (const line of name.lines) {
    ctx.fillText(line, 540, y);
    y += name.size * 1.12;
  }
  y += 4;
  ctx.fillStyle = MUTED;
  ctx.font = 'italic 34px "Noto Sans", sans-serif';
  ctx.fillText(species.scientificName, 540, y);
  y += 70;

  // The share line.
  ctx.fillStyle = INK;
  ctx.font = '500 36px "Noto Sans", sans-serif';
  for (const line of wrap(ctx, "It's in my care, and no one else on WIOF has it.", 860)) {
    ctx.fillText(line, 540, y);
    y += 48;
  }

  // Red List pill.
  if (species.iucn && IUCN_INFO[species.iucn.code]) {
    const info = IUCN_INFO[species.iucn.code];
    const tone = TONE[info.tone];
    const text = `IUCN Red List: ${info.label}`;
    ctx.font = '700 28px "Noto Sans", sans-serif';
    const tw = ctx.measureText(text).width + 56;
    y += 10;
    ctx.fillStyle = tone.bg;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(540 - tw / 2, y - 36, tw, 54, 27) : ctx.rect(540 - tw / 2, y - 36, tw, 54);
    ctx.fill();
    ctx.fillStyle = tone.fg;
    ctx.fillText(text, 540, y);
  }

  // Footer: logo, invitation, credit.
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, 1190);
  ctx.lineTo(1000, 1190);
  ctx.stroke();
  try {
    const logo = await loadImage(LOGO, false);
    const lh = 64, lw = (logo.naturalWidth / logo.naturalHeight) * lh;
    ctx.drawImage(logo, 80, 1214, lw, lh);
  } catch {
    // The card still works without the logo.
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAL_TEXT;
  ctx.font = '700 30px "Noto Sans", sans-serif';
  ctx.fillText('Meet yours at worldisonefamily.com', 1000, 1252);
  ctx.textAlign = 'center';
  ctx.fillStyle = MUTED;
  ctx.font = '400 20px "Noto Sans", sans-serif';
  const credit = `Photo: ${species.photo.author} · ${species.photo.licence} · Wikimedia Commons`;
  const creditLines = wrap(ctx, credit, 940).slice(0, 2);
  creditLines.forEach((line, i) => ctx.fillText(line, 540, 1308 + i * 24));

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'));
}
