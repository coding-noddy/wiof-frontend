import { newsVideoFrom } from './NewsVideo';

/**
 * WIOF Voice (9.1.0, docs/VOICE_PROPOSAL.md): environmental issues to know
 * about, pass on and speak up for. Written by the WIOF team in Admin → Voice;
 * the public reads published items at /voice and /voice/{id}.
 *
 * A petition only links out: to another site, or to an email the visitor
 * writes and sends from their own email app. WIOF never learns who signed,
 * so there are no signature counts and no Passport stamps for it.
 */

export type VoiceType = 'post' | 'petition';
export type VoiceActionKind = 'link' | 'email';

export interface VoiceItem {
  id?: string;
  type: VoiceType;
  /** Up to 120 characters. */
  title: string;
  /** Up to 280 characters: the card text and the share preview. */
  summary: string;
  /** Optional, up to 2,000 characters of plain text (line breaks kept). */
  body: string;
  /** '' or an element slug (air, water, earth, energy, spirit). */
  element: string;
  /** File name in Storage `voice-images/`, or '' for none. */
  imageName: string;
  /** Download URL saved at upload time, or ''. */
  imageUrl: string;
  /** 9.4.0: '' or a video, any link (YouTube, Vimeo, a video file, or a page to open). Older items have none. */
  videoLink?: string;
  /** Where the information comes from: optional name and http(s) link. */
  sourceName: string;
  sourceUrl: string;
  /** Petitions: who runs it ("Run by {organiser}, not by WIOF"). '' for posts. */
  organiser: string;
  /** Petitions: 'link' or 'email'. '' for posts. */
  actionKind: VoiceActionKind | '';
  /** actionKind 'link': where people sign. */
  actionUrl: string;
  /** actionKind 'email': who the visitor writes to, and the text they start from. */
  emailTo: string;
  emailSubject: string;
  emailBody: string;
  /** '' or 'YYYY-MM-DD': a petition moves to Closed at the end of that day (India time). */
  closesOn: string;
  published: boolean;
  /** Set when it is first published; the list is newest first by this. */
  publishedAt?: any;
  updatedAt?: any;
  updatedBy?: string;
}

export const VOICE_LIMITS = {
  TITLE: 120,
  SUMMARY: 280,
  BODY: 2000,
  SOURCE_NAME: 80,
  ORGANISER: 80,
  EMAIL_SUBJECT: 150,
  EMAIL_BODY: 1500
} as const;

export const VOICE_TYPE_LABELS: Record<VoiceType, string> = {
  post: 'Post',
  petition: 'Petition'
};

/** Same check as firestore.rules: an http(s) link to a real-looking host, no spaces. */
const WEB_LINK = /^https?:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]+)?([\/?#][^\s]*)?$/;

/** Same check as firestore.rules. */
const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

export function isWebLink(url: string | null | undefined): boolean {
  const u = (url || '').trim();
  return u.length <= 2000 && WEB_LINK.test(u);
}

export function isEmailAddress(email: string | null | undefined): boolean {
  const e = (email || '').trim();
  return e.length <= 254 && EMAIL.test(e);
}

/** "change.org" from "https://www.change.org/p/…"; '' when it isn't a web link. */
export function linkHost(url: string | null | undefined): string {
  if (!isWebLink(url)) return '';
  try {
    return new URL((url || '').trim()).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** When it closes: the end of its closing day in India time (as workshops), or null. */
export function voiceClosesAt(item: Pick<VoiceItem, 'closesOn'>): Date | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(item.closesOn || '') ? new Date(`${item.closesOn}T23:59:59+05:30`) : null;
}

export function isVoiceClosed(item: Pick<VoiceItem, 'closesOn'>, now: Date = new Date()): boolean {
  const closes = voiceClosesAt(item);
  return !!closes && now.getTime() > closes.getTime();
}

/** 'YYYY-MM-DD' as a local date for showing the day (new Date('YYYY-MM-DD') is UTC and can show the day before). */
export function closingDay(item: Pick<VoiceItem, 'closesOn'>): Date | null {
  if (!voiceClosesAt(item)) return null;
  const [y, m, d] = item.closesOn.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** A Firestore Timestamp, a Date or nothing, as a Date or null. */
export function voicePublishedDate(item: Pick<VoiceItem, 'publishedAt'>): Date | null {
  const at = item.publishedAt;
  if (!at) return null;
  if (at instanceof Date) return at;
  if (typeof at.toDate === 'function') return at.toDate();
  return null;
}

/** Newest first; items not yet published (admin drafts) go first. */
export function byNewestFirst(a: VoiceItem, b: VoiceItem): number {
  const ta = voicePublishedDate(a)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  const tb = voicePublishedDate(b)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return tb - ta;
}

/**
 * The mailto: link for an email petition: the address, subject and text
 * filled in, for the visitor to edit and send themselves. Line breaks become
 * CRLF, as mailto: links expect. The address has been checked, so it is used as is.
 */
export function voiceMailto(item: Pick<VoiceItem, 'emailTo' | 'emailSubject' | 'emailBody'>): string {
  const crlf = (text: string) => (text || '').replace(/\r?\n/g, '\r\n');
  return `mailto:${(item.emailTo || '').trim()}`
    + `?subject=${encodeURIComponent(crlf(item.emailSubject))}`
    + `&body=${encodeURIComponent(crlf(item.emailBody))}`;
}

/** The email as text to copy, for people without an email app. */
export function voiceEmailText(item: Pick<VoiceItem, 'emailTo' | 'emailSubject' | 'emailBody'>): string {
  return `To: ${(item.emailTo || '').trim()}\nSubject: ${item.emailSubject || ''}\n\n${item.emailBody || ''}`;
}

/**
 * What stops an item from being saved, in words for the admin form; empty
 * when it can be saved. The same checks as firestore.rules.
 */
export function voiceProblems(item: VoiceItem): string[] {
  const problems: string[] = [];
  if (!item.title.trim()) problems.push('Add a title.');
  if (!item.summary.trim()) problems.push('Add a summary.');
  if (item.sourceUrl.trim() && !isWebLink(item.sourceUrl)) problems.push('The source link must start with https://.');
  if ((item.videoLink || '').trim() && !newsVideoFrom(item.videoLink)) problems.push('The video link must start with https:// (or be a YouTube video ID).');
  if (item.type === 'petition') {
    if (!item.organiser.trim()) problems.push('Say who runs the petition.');
    if (item.actionKind === 'link' && !isWebLink(item.actionUrl)) problems.push('Add the petition link, starting with https://.');
    if (item.actionKind === 'email') {
      if (!isEmailAddress(item.emailTo)) problems.push('Add the email address people write to.');
      if (!item.emailSubject.trim()) problems.push('Add the email subject.');
      if (!item.emailBody.trim()) problems.push('Add the email text.');
    }
    if (!item.actionKind) problems.push('Choose how people sign: a link or an email.');
  }
  return problems;
}

/**
 * The fields saved for an item, trimmed, with the fields that don't belong to
 * its type emptied (a post has no petition fields; a link petition has no
 * email, and the reverse), so firestore.rules accept it.
 */
export function cleanVoiceItem(item: VoiceItem): Omit<VoiceItem, 'id' | 'publishedAt' | 'updatedAt' | 'updatedBy'> {
  const petition = item.type === 'petition';
  const kind = petition ? item.actionKind : '';
  return {
    type: item.type,
    title: item.title.trim(),
    summary: item.summary.trim(),
    body: (item.body || '').trim(),
    element: item.element || '',
    imageName: item.imageUrl ? item.imageName || '' : '',
    imageUrl: item.imageName ? item.imageUrl || '' : '',
    videoLink: (item.videoLink || '').trim(),
    sourceName: (item.sourceName || '').trim(),
    sourceUrl: (item.sourceUrl || '').trim(),
    organiser: petition ? item.organiser.trim() : '',
    actionKind: kind,
    actionUrl: kind === 'link' ? item.actionUrl.trim() : '',
    emailTo: kind === 'email' ? item.emailTo.trim() : '',
    emailSubject: kind === 'email' ? item.emailSubject.trim() : '',
    emailBody: kind === 'email' ? item.emailBody.trim() : '',
    closesOn: petition ? item.closesOn || '' : '',
    published: !!item.published
  };
}

export const emptyVoiceItem = (): VoiceItem => ({
  type: 'post',
  title: '',
  summary: '',
  body: '',
  element: '',
  imageName: '',
  imageUrl: '',
  videoLink: '',
  sourceName: '',
  sourceUrl: '',
  organiser: '',
  actionKind: '',
  actionUrl: '',
  emailTo: '',
  emailSubject: '',
  emailBody: '',
  closesOn: '',
  published: false
});

/** Each element's brand pattern (src/assets/brand/patterns), the art on a card without an image. */
export const VOICE_ELEMENT_PATTERNS: Record<string, string> = {
  air: 'wind',
  water: 'waves',
  earth: 'terrain',
  energy: 'rays',
  spirit: 'circles'
};

/** Whole days until a petition closes (0 on its last day), or null when it has no closing date or has closed. */
export function daysLeft(item: Pick<VoiceItem, 'closesOn'>, now: Date = new Date()): number | null {
  const closes = voiceClosesAt(item);
  if (!closes || now.getTime() > closes.getTime()) return null;
  return Math.floor((closes.getTime() - now.getTime()) / 86400000);
}

/** "Last day", "1 day left", "12 days left". */
export function daysLeftLabel(days: number): string {
  return days === 0 ? 'Last day' : days === 1 ? '1 day left' : `${days} days left`;
}

/** Items in the member's elements, newest first, leaving closed petitions out. */
export function itemsForElements(items: VoiceItem[], elements: string[], now: Date = new Date(), limit = 3): VoiceItem[] {
  const chosen = new Set(elements);
  return items.filter((i) => chosen.has(i.element) && !isVoiceClosed(i, now)).slice(0, limit);
}
