import { YOUTUBE_ID, youtubeIdFrom } from './RelatedContent';

/**
 * A news story's video (9.4.0), from whatever link the editor pasted.
 * YouTube and Vimeo play inside the card, a direct video file plays in the
 * browser's own player, and any other page (Instagram, Facebook, X, a news
 * site) opens in a new tab: those sites don't allow playing inside other sites.
 */
export type NewsVideo =
  | { kind: 'youtube'; id: string }
  | { kind: 'vimeo'; id: string }
  | { kind: 'file'; url: string }
  | { kind: 'link'; url: string; host: string };

const VIMEO = /^https:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d+)(?:[/?#]|$)/i;
const VIDEO_FILE = /\.(mp4|webm|ogv|ogg|mov|m4v)(?:[?#]|$)/i;

export function newsVideoFrom(link: string | null | undefined): NewsVideo | null {
  const value = (link || '').trim();
  if (!value) return null;
  // A bare YouTube ID is how older stories were saved.
  if (YOUTUBE_ID.test(value)) return { kind: 'youtube', id: value };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test(url.hostname)) {
    const youtube = youtubeIdFrom(value);
    return youtube ? { kind: 'youtube', id: youtube } : null;
  }
  const vimeo = value.match(VIMEO);
  if (vimeo) return { kind: 'vimeo', id: vimeo[1] };
  if (VIDEO_FILE.test(url.pathname)) return { kind: 'file', url: url.href };
  return { kind: 'link', url: url.href, host: url.hostname.replace(/^www\./, '') };
}
