/**
 * WIOF Buddy (docs/SPECIES_PROPOSAL.md): an animal or bird given to a member
 * to take care of. No one else on WIOF has it.
 *
 * The facts come from Wikidata and the photos from Wikimedia Commons
 * (scripts/build-buddy-catalogue.js); every page shows where they came from.
 * "Taking care" means learning, speaking up and acting for its kind: the
 * wording never claims a real adoption, a donation or an effect on the animal.
 */

export type BuddyGroup = 'Mammal' | 'Bird' | 'Reptile' | 'Amphibian' | 'Fish' | 'Invertebrate';
export type BuddyElement = 'air' | 'water' | 'earth';
export type IucnCode = 'EX' | 'EW' | 'CR' | 'EN' | 'VU' | 'NT' | 'LC' | 'DD';

export interface BuddySpecies {
  slug: string;
  no: number;
  commonName: string;
  commonNameHi?: string | null;
  scientificName: string;
  group: BuddyGroup;
  element: BuddyElement;
  region?: string | null;
  rank?: string | null;
  iucn?: { code: IucnCode; label: string; asOf?: string | null; source: string } | null;
  wikidataId: string;
  wikipediaUrl?: string | null;
  /** The opening of its English Wikipedia article (CC BY-SA 4.0), saved at import and shown with credit. */
  story?: BuddyStory | null;
  /** Its own special days (scripts/data/buddy-days.json); without any it celebrates World Wildlife Day. */
  days?: BuddyDay[] | null;
  photo: {
    card: string;
    og: string;
    avatar: string;
    author: string;
    licence: string;
    licenceUrl?: string | null;
    sourceUrl: string;
  };
  isActive: boolean;
  claimed: boolean;
}

/**
 * Whether a species is shown on the site. Switching one off (isActive false)
 * only stops it going to new members: whoever already has it keeps it.
 * functions/buddy.js buddyShown is the same rule.
 */
export function isShown(species: Pick<BuddySpecies, 'isActive' | 'claimed'>): boolean {
  return species.isActive !== false || species.claimed === true;
}

export interface BuddyStory {
  /** Plain text; paragraphs separated by a blank line. */
  text: string;
  source: string;
  title: string;
  url: string;
  licence: string;
  licenceUrl: string;
  /** YYYY-MM-DD, when it was read from Wikipedia. */
  retrieved: string;
}

/**
 * A special day for a buddy's kind (docs/SPECIES_PROPOSAL.md §12), started by the
 * UN, a treaty body or a named conservation group. `when` is a fixed date
 * (month 1-12) or a weekday rule (weekday 0 Sunday … 6 Saturday; nth 1 first, -1 last).
 * Mirrors functions/buddy-days.js.
 */
export interface BuddyDay {
  id: string;
  name: string;
  when: { month: number; day?: number; weekday?: number; nth?: number };
  founder: string;
  url: string;
  /** Only the default day: what it is for. */
  note?: string;
}

export const DEFAULT_BUDDY_DAY: BuddyDay = {
  id: 'world-wildlife-day',
  name: 'World Wildlife Day',
  when: { month: 3, day: 3 },
  founder: 'the UN General Assembly (2013)',
  url: 'https://www.un.org/en/observances/world-wildlife-day',
  note: 'a UN day for all wild animals and plants'
};

/** The day of the month a rule falls on in a year, or null (functions/buddy-days.js buddyDayDate). */
export function buddyDayOfMonth(when: BuddyDay['when'], year: number): number | null {
  const m = when?.month;
  if (!Number.isInteger(m) || m < 1 || m > 12) return null;
  const daysIn = new Date(Date.UTC(year, m, 0)).getUTCDate();
  if (Number.isInteger(when.day)) return when.day! >= 1 && when.day! <= daysIn ? when.day! : null;
  const wd = when.weekday, nth = when.nth;
  if (!Number.isInteger(wd) || wd! < 0 || wd! > 6 || !Number.isInteger(nth) || nth === 0) return null;
  if (nth! > 0) {
    const first = new Date(Date.UTC(year, m - 1, 1)).getUTCDay();
    const day = 1 + ((wd! - first + 7) % 7) + (nth! - 1) * 7;
    return day <= daysIn ? day : null;
  }
  const lastDow = new Date(Date.UTC(year, m - 1, daysIn)).getUTCDay();
  const day = daysIn - ((lastDow - wd! + 7) % 7) + (nth! + 1) * 7;
  return day >= 1 ? day : null;
}

/** A species' days: its own, or World Wildlife Day. */
export function buddyDaysOf(s: Pick<BuddySpecies, 'days'> | null | undefined): BuddyDay[] {
  const own = (s?.days || []).filter((d) => d && d.id && d.when);
  return own.length ? own : [DEFAULT_BUDDY_DAY];
}

/** The buddy's next special day from today (today counts), in the member's own time. */
export function nextBuddyDay(s: Pick<BuddySpecies, 'days'> | null | undefined, now: Date = new Date()): { day: BuddyDay; date: Date; inDays: number } | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let best: { day: BuddyDay; date: Date; inDays: number } | null = null;
  for (const day of buddyDaysOf(s)) {
    for (const year of [today.getFullYear(), today.getFullYear() + 1]) {
      const dom = buddyDayOfMonth(day.when, year);
      if (!dom) continue;
      const date = new Date(year, day.when.month - 1, dom);
      const inDays = Math.round((date.getTime() - today.getTime()) / 86400000);
      if (inDays < 0) continue;
      if (!best || inDays < best.inDays) best = { day, date, inDays };
      break;
    }
  }
  return best;
}

/** The buddy's special day that falls on this date (the member's local calendar day), if any. */
export function buddyDayOnDate(s: Pick<BuddySpecies, 'days'> | null | undefined, date: Date): BuddyDay | null {
  return buddyDaysOf(s).find((d) => d.when.month === date.getMonth() + 1 && buddyDayOfMonth(d.when, date.getFullYear()) === date.getDate()) || null;
}

/** A WIOF blog post or news story, as the buddy looks for one about its kind. */
export interface KindStoryCandidate {
  id: string;
  kind: 'blog' | 'news';
  title: string;
  /** The words searched as well as the title (a blog's short description, a story's text). */
  text?: string | null;
  link: string;
  fragment?: string;
  /** Milliseconds; the newest match wins. */
  date: number;
}

const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether a story is about this species: it names the species in full (or by
 * its scientific name), as a whole word, plural allowed. "Cheetah" matches
 * "Project Cheetah"; "Western Honey Bee" does not match a post on "honey
 * bees" in general, and "Honey Badger" does not match "honey". Better to miss a story
 * than to send the member to one that isn't about their buddy.
 */
export function isAboutKind(s: Pick<BuddySpecies, 'commonName' | 'scientificName'>, story: Pick<KindStoryCandidate, 'title' | 'text'>): boolean {
  const hay = `${story.title || ''} ${story.text || ''}`;
  const names = [s.commonName, s.scientificName].filter((n) => n && n.trim().length >= 3);
  return names.some((n) => new RegExp(`(^|[^\\p{L}])${escapeRe(n.trim()).replace(/\s+/g, '[\\s-]+')}(e?s)?(?!\\p{L})`, 'iu').test(hay));
}

/** The newest story about the buddy's kind that the member hasn't opened from the buddy yet. */
export function storyAboutKind(s: Pick<BuddySpecies, 'commonName' | 'scientificName'>, stories: KindStoryCandidate[], opened: ReadonlySet<string> = new Set()): KindStoryCandidate | null {
  return stories
    .filter((st) => !opened.has(st.id) && isAboutKind(s, st))
    .sort((a, b) => b.date - a.date)[0] || null;
}

/**
 * The buddy's hello (the first line of the day), like a language-app
 * mascot: by name, by the time of day, and by how long since it last saw
 * the member on this device. `gapDays` null: the first time here.
 */
export function welcomeLine(firstName: string, commonName: string, gapDays: number | null, hour: number): string {
  const name = firstName ? `, ${firstName}` : '';
  const part = hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 17 ? 'Good afternoon' : hour >= 17 && hour < 22 ? 'Good evening' : 'Hello';
  if (gapDays === null) return `Hi${firstName ? ` ${firstName}` : ''}! I'm your ${commonName}. No one else on WIOF has me.`;
  if (gapDays <= 0) return `Hello again${name}! Back for more? I like that.`;
  if (gapDays === 1) return `${part}${name}! Welcome back. I'm so happy to see you.`;
  if (gapDays < 7) return `Welcome back${name}! It's been ${gapDays} days. I missed you.`;
  if (gapDays < 30) return `${firstName ? `${firstName}, you're` : "You're"} back! It's been ${gapDays} days, and I missed you a lot.`;
  return `${firstName ? `${firstName}, you came` : 'You came'} back! It's been ${gapDays} days. I'm still here, and so glad you are too.`;
}

/** "29 July". */
export function buddyDayLabel(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
}

/** A story's paragraphs, for the page. */
export function storyParagraphs(story: Pick<BuddyStory, 'text'> | null | undefined): string[] {
  return String(story?.text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

/** What assignBuddy (functions/buddy.js) answers. */
export interface BuddyAssignment {
  slug: string;
  isNew: boolean;
}

/** The share line agreed with the user (2026-12-13). */
export function buddyShareText(name: string): string {
  return `Meet my WIOF Buddy, the ${name}. It's in my care, and no one else on WIOF has it.`;
}

/** How a buddy moves on screen, by its group (CSS classes in _buddy-motion.scss). */
export function buddyMotion(group: BuddyGroup | string): 'flutter' | 'peek' | 'slide' | 'hop' | 'swim' | 'bob' {
  switch (group) {
    case 'Bird': return 'flutter';
    case 'Mammal': return 'peek';
    case 'Reptile': return 'slide';
    case 'Amphibian': return 'hop';
    case 'Fish': return 'swim';
    default: return 'bob';
  }
}

export const ELEMENT_NAME: Record<BuddyElement, string> = { air: 'Air', water: 'Water', earth: 'Earth' };

/** Red List categories in plain words, worst first. */
export const IUCN_INFO: Record<IucnCode, { label: string; plain: string; tone: 'grave' | 'warn' | 'calm' | 'unknown' }> = {
  EX: { label: 'Extinct', plain: 'No longer exists anywhere.', tone: 'grave' },
  EW: { label: 'Extinct in the Wild', plain: 'Survives only in care, not in the wild.', tone: 'grave' },
  CR: { label: 'Critically Endangered', plain: 'At extremely high risk of dying out in the wild.', tone: 'grave' },
  EN: { label: 'Endangered', plain: 'At very high risk of dying out in the wild.', tone: 'warn' },
  VU: { label: 'Vulnerable', plain: 'At high risk of dying out in the wild.', tone: 'warn' },
  NT: { label: 'Near Threatened', plain: 'Close to being at risk.', tone: 'calm' },
  LC: { label: 'Least Concern', plain: 'Not at risk for now, but still needs healthy habitats.', tone: 'calm' },
  DD: { label: 'Data Deficient', plain: "Too little is known to say how it's doing.", tone: 'unknown' }
};

/** "a bird", "an amphibian"… for friendly sentences. */
export function groupNoun(group: BuddyGroup | string): string {
  const nouns: Record<string, string> = { Mammal: 'a mammal', Bird: 'a bird', Reptile: 'a reptile', Amphibian: 'an amphibian', Fish: 'a fish', Invertebrate: 'an invertebrate' };
  return nouns[group] || 'an animal';
}

/** Ways to take care of a buddy's kind: honest, small, and linked to real pages. */
export function careIdeas(s: Pick<BuddySpecies, 'commonName' | 'element' | 'wikipediaUrl' | 'story'>): { icon: string; title: string; text: string; link?: string; external?: boolean }[] {
  const element = ELEMENT_NAME[s.element];
  const ideas: { icon: string; title: string; text: string; link?: string; external?: boolean }[] = [];
  // With its story on the page, the card would only repeat it.
  if (s.wikipediaUrl && !s.story) {
    ideas.push({ icon: 'book-outline', title: 'Learn its story', text: `Where it lives, what it eats and what threatens it.`, link: s.wikipediaUrl, external: true });
  }
  ideas.push({ icon: 'leaf-outline', title: `Do one ${element} action`, text: `Small things that help the places its kind needs.`, link: `/element/${s.element}/take-action` });
  ideas.push({ icon: 'megaphone-outline', title: 'Speak up for it', text: `Share your buddy so more people meet the ${s.commonName}.` });
  return ideas;
}

/** One thing the buddy says, with somewhere to go if there is one. */
export interface CompanionLine {
  text: string;
  /** A router link, and its fragment, for the bubble's button. */
  link?: string;
  fragment?: string;
  linkLabel?: string;
  /** A nudge about the member's own progress (shown first; on phones it earns the "something new" dot). */
  nudge?: boolean;
  /** A story about its kind: once followed, the buddy doesn't bring it up again. */
  storyId?: string;
}

/** What the member has been doing, as far as the home page already knows. Anything unknown is left out. */
export interface CompanionContext {
  firstName: string;
  /** The next unfinished first step, while the first-steps checklist is showing. */
  nextStep?: { title: string; link: string; fragment?: string } | null;
  /** Actions done in the buddy's element (user_metrics.actionsByElement); undefined while unknown. */
  elementActions?: number;
  /** Days in a row on WIOF (users.currentStreak). */
  streak?: number;
  /** The newest Passport stamp, if earned in the last two weeks. */
  newStamp?: { name: string } | null;
  /** The newest Voice item, if published in the last two weeks. */
  newVoice?: { id: string; title: string; type: 'post' | 'petition' } | null;
  /** Whole days since the buddy was revealed (0 on the day itself); undefined while unknown. */
  daysTogether?: number;
  /** The Buddy Keeper stamp while it is not yet earned: its name, its target and the days done so far. */
  keeper?: { name: string; target: number; done: number } | null;
  /** The buddy's next special day, when it is today or within a week. */
  buddyDay?: { name: string; inDays: number; date: string; isDefault: boolean } | null;
  /** Days since the buddy last greeted the member on this device (null: never), and the local hour. */
  welcome?: { gapDays: number | null; hour: number } | null;
  /** The member's story about the buddy: where it stands; `fresh` = published in the last two weeks. */
  story?: { status: 'none' | 'draft' | 'submitted' | 'returned' | 'published'; fresh?: boolean } | null;
  /** A WIOF blog or news story about the buddy's kind, not yet opened from the buddy. */
  kindStory?: { id: string; kind: 'blog' | 'news'; title: string; link: string; fragment?: string } | null;
}

/** The Passport stamp for actions in the buddy's element (functions/passport-catalogue.js). */
export const BUDDY_KEEPER_STAMP = 'buddy-keeper';

/** Whole calendar days from the reveal to now, in the member's own time zone (0 on the day of the reveal). */
export function daysTogether(assignedAt: Date | null | undefined, now: Date = new Date()): number | undefined {
  if (!assignedAt || isNaN(assignedAt.getTime())) return undefined;
  const start = new Date(assignedAt.getFullYear(), assignedAt.getMonth(), assignedAt.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((today.getTime() - start.getTime()) / 86400000));
}

/** Days worth marking: a week, a month, then round numbers and every year. */
export function isTogetherMilestone(days: number): boolean {
  return [7, 30, 50, 100, 200, 300].includes(days) || (days > 0 && days % 365 === 0);
}

const ORDINAL = (n: number) => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] || 'th';
  return `${n}${suffix}`;
};
const YEARS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** What the buddy says on a milestone day. */
export function milestoneLine(days: number): string {
  if (days % 365 === 0) {
    const years = days / 365;
    return `Today it's ${YEARS[years - 1] || years} year${years === 1 ? '' : 's'} since we met. Thank you for looking after my kind!`;
  }
  return `Today is our ${ORDINAL(days)} day together. Thank you for looking after my kind!`;
}

/** "Birds like me", "Fish like me"… */
const KIND_PLURAL: Record<string, string> = { Mammal: 'Mammals', Bird: 'Birds', Reptile: 'Reptiles', Amphibian: 'Amphibians', Fish: 'Fish', Invertebrate: 'Little creatures' };

/** "an Air action", "a Water action". */
const anElement = (name: string) => `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;

/**
 * What the buddy says on the home page, in turn: a hello, then nudges from the
 * member's real progress (the next first step, an action in its element, a new
 * stamp, the streak, something new on Voice), then facts about its kind.
 * Every line is true; none claims the member saves or affects the animal.
 */
export function companionLines(s: Pick<BuddySpecies, 'commonName' | 'group' | 'element' | 'iucn' | 'slug'>, ctx: CompanionContext): CompanionLine[] {
  const element = ELEMENT_NAME[s.element];
  const hi = ctx.firstName ? `Hi ${ctx.firstName}!` : 'Hi!';
  const lines: CompanionLine[] = [{
    text: ctx.welcome ? welcomeLine(ctx.firstName, s.commonName, ctx.welcome.gapDays, ctx.welcome.hour) : `${hi} I'm your ${s.commonName}. No one else on WIOF has me.`
  }];
  const special = ctx.buddyDay;
  if (special && special.inDays === 0) {
    lines.push({
      text: special.isDefault
        ? `Today is ${special.name}, a day for every wild animal, me included! Thank you for being here.`
        : `Today is ${special.name}, my special day! Thank you for being here.`,
      link: `/buddy/${s.slug}`, linkLabel: 'My page', nudge: true
    });
  } else if (special && special.inDays > 0 && special.inDays <= 7) {
    const when = special.inDays === 1 ? 'tomorrow' : `in ${special.inDays} days`;
    lines.push({ text: `My special day is ${when}: ${special.name}, ${special.date}. Come and see me then!`, link: `/buddy/${s.slug}`, linkLabel: 'My page', nudge: true });
  }
  const days = ctx.daysTogether;
  if (typeof days === 'number' && isTogetherMilestone(days)) {
    lines.push({ text: milestoneLine(days), link: `/buddy/${s.slug}`, linkLabel: 'My page', nudge: true });
  }

  if (ctx.nextStep) {
    lines.push({ text: `Your next first step: ${ctx.nextStep.title.toLowerCase()}. I'll be right here.`, link: ctx.nextStep.link, fragment: ctx.nextStep.fragment, linkLabel: "Let's go", nudge: true });
  }
  const actions = ctx.elementActions;
  const keeper = ctx.keeper;
  if (keeper && keeper.done < keeper.target) {
    // Until the Buddy Keeper stamp is earned, the action nudge points at it.
    const left = keeper.target - keeper.done;
    const more = keeper.done > 0 ? ` on ${left} more day${left === 1 ? '' : 's'}` : ` on ${keeper.target} different days`;
    lines.push({ text: `Take ${anElement(element)} action${more}, and we'll earn the ${keeper.name} stamp together.`, link: `/element/${s.element}/take-action`, linkLabel: 'Find one', nudge: true });
  } else if (actions === 0) {
    lines.push({ text: `You haven't tried ${anElement(element)} action yet. ${KIND_PLURAL[s.group] || 'Animals'} like me would love that.`, link: `/element/${s.element}/take-action`, linkLabel: 'Find one', nudge: true });
  } else if (typeof actions === 'number' && actions > 0) {
    lines.push({ text: `You've done ${actions} ${element} action${actions === 1 ? '' : 's'}. Shall we find another?`, link: `/element/${s.element}/take-action`, linkLabel: 'Show me', nudge: true });
  }
  if (ctx.newStamp) {
    lines.push({ text: `New in your Planet Passport: the ${ctx.newStamp.name} stamp. Let's go and look!`, link: '/passport', linkLabel: 'Open Passport', nudge: true });
  }
  if ((ctx.streak || 0) >= 2) {
    lines.push({ text: `${ctx.streak} days in a row on WIOF. I love seeing you here.`, nudge: true });
  }
  const story = ctx.story;
  const storyLink = { link: `/buddy/${s.slug}`, fragment: 'my-story' };
  if (story?.status === 'returned') {
    lines.push({ text: 'WIOF sent my story back with a note. Shall we look at it together?', ...storyLink, linkLabel: 'See the note', nudge: true });
  } else if (story?.status === 'published' && story.fresh) {
    lines.push({ text: 'Our story is published on WIOF! Thank you for telling it.', ...storyLink, linkLabel: 'Read it', nudge: true });
  } else if (story?.status === 'draft') {
    lines.push({ text: 'Your story about me is saved. Shall we finish it?', ...storyLink, linkLabel: 'Finish it', nudge: true });
  } else if (story?.status === 'none' && typeof days === 'number' && days >= 1) {
    lines.push({ text: 'Shall we write my story together? Four short questions, with a link for each answer.', ...storyLink, linkLabel: "Let's start", nudge: true });
  } else if (story?.status === 'submitted') {
    lines.push({ text: "My story is with WIOF for checking. I can't wait to see it!" });
  }
  if (ctx.kindStory) {
    const st = ctx.kindStory;
    lines.push(st.kind === 'news'
      ? { text: `In the news this week, about my kind: "${st.title}"`, link: st.link, fragment: st.fragment, linkLabel: 'See it', nudge: true, storyId: st.id }
      : { text: `WIOF has a story about my kind: "${st.title}". Shall we read it?`, link: st.link, linkLabel: 'Read it', nudge: true, storyId: st.id });
  }
  if (ctx.newVoice) {
    lines.push({ text: `New on Voice: "${ctx.newVoice.title}"`, link: `/voice/${ctx.newVoice.id}`, linkLabel: ctx.newVoice.type === 'petition' ? 'See the petition' : 'Read it', nudge: true });
  }

  if (typeof days === 'number' && days >= 2 && !isTogetherMilestone(days)) {
    lines.push({ text: `We've been together ${days} days. I'm glad it's you.` });
  }
  if (s.iucn && IUCN_INFO[s.iucn.code]) {
    lines.push({ text: `On the IUCN Red List my kind is "${IUCN_INFO[s.iucn.code].label}". ${IUCN_INFO[s.iucn.code].plain}`, link: `/buddy/${s.slug}`, linkLabel: 'My page' });
  }
  lines.push({ text: 'Share me with a friend, and they can meet a buddy of their own.', link: `/buddy/${s.slug}`, linkLabel: 'Share me' });
  return lines;
}

// ─── Buddy stories (docs/SPECIES_PROPOSAL.md §14; functions/buddy-stories.js) ───

export type StoryQuestion = 'home' | 'food' | 'threat' | 'help';

/** The four questions a member answers about their buddy, in order. */
export const STORY_QUESTIONS: { key: StoryQuestion; title: string; ask: string; hint: string }[] = [
  { key: 'home', title: 'Where it lives', ask: 'Where does it live?', hint: 'Its habitat, and the parts of the world where it is found.' },
  { key: 'food', title: 'What it eats', ask: 'What does it eat?', hint: 'Its food, and how it finds it.' },
  { key: 'threat', title: 'Its biggest threat', ask: 'What is the biggest threat to it?', hint: 'What puts its kind at risk, from a source you trust.' },
  { key: 'help', title: 'How people can help', ask: 'What is one thing people can do to help it?', hint: 'Something real that a person can do, at home or by supporting others.' }
];

/** Same limits as functions/buddy-stories.js. */
export const STORY_MIN = 30;
export const STORY_MAX = 600;
const STORY_URL = /^https?:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:\d+)?([/?#][^\s]*)?$/;

export interface StoryAnswer {
  text: string;
  source: string;
}

export type StoryAnswers = Record<StoryQuestion, StoryAnswer>;

/** The member's own story (buddy_stories/{uid}), read only by them and admins. */
export interface BuddyStoryDraft {
  uid: string;
  slug: string;
  answers: StoryAnswers;
  /** They said they are 18 or older: the published story shows their first name. */
  adult: boolean;
  status: 'draft' | 'submitted' | 'published' | 'returned';
  /** WIOF's note when it was sent back. */
  note?: string;
  submittedAt?: { toDate(): Date } | null;
  publishedAt?: { toDate(): Date } | null;
  updatedAt?: { toDate(): Date } | null;
}

/** A published story (buddy_story_public/{slug}): no uid, a first name at most. */
export interface BuddyStoryPublic {
  slug: string;
  commonName: string;
  element: BuddyElement | null;
  answers: StoryAnswers;
  byline: string | null;
  publishedAt?: { toDate(): Date } | null;
}

/**
 * Home's "Buddy story of the week": one published story, the same for
 * everyone all week (weeks start on Monday), taking turns in a fixed order.
 */
export function storyOfTheWeek<T extends { slug: string }>(stories: T[], today: Date): T | null {
  if (!stories.length) return null;
  const order = [...stories].sort((a, b) => a.slug.localeCompare(b.slug));
  const day = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000);
  // 1 January 1970 was a Thursday: shift so each week runs Monday to Sunday.
  const week = Math.floor((day + 3) / 7);
  return order[week % order.length];
}

export function emptyStoryAnswers(): StoryAnswers {
  return { home: { text: '', source: '' }, food: { text: '', source: '' }, threat: { text: '', source: '' }, help: { text: '', source: '' } };
}

/** What is still missing or wrong, per question (complete: the story is being sent to WIOF). */
export function storyProblems(answers: StoryAnswers, complete: boolean): Partial<Record<StoryQuestion, string>> {
  const problems: Partial<Record<StoryQuestion, string>> = {};
  for (const q of STORY_QUESTIONS) {
    const a = answers[q.key] || { text: '', source: '' };
    const text = (a.text || '').trim();
    const source = (a.source || '').trim();
    if (text.length > STORY_MAX) problems[q.key] = `Please keep it under ${STORY_MAX} characters.`;
    else if (source && !STORY_URL.test(source)) problems[q.key] = 'The source needs to be a full web link, starting with https://';
    else if (complete && text.length < STORY_MIN) problems[q.key] = `Please write at least ${STORY_MIN} characters.`;
    else if (complete && !source) problems[q.key] = 'Please add the link you found this on.';
  }
  return problems;
}

/** "iucnredlist.org" for a source link. */
export function sourceLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** "Researched by Asha, a WIOF member" or "Researched by a WIOF member". */
export function storyByline(byline: string | null | undefined): string {
  return byline ? `Researched by ${byline}, a WIOF member` : 'Researched by a WIOF member';
}

