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
  const lines: CompanionLine[] = [{ text: `${hi} I'm your ${s.commonName}. No one else on WIOF has me.` }];

  if (ctx.nextStep) {
    lines.push({ text: `Your next first step: ${ctx.nextStep.title.toLowerCase()}. I'll be right here.`, link: ctx.nextStep.link, fragment: ctx.nextStep.fragment, linkLabel: "Let's go", nudge: true });
  }
  const actions = ctx.elementActions;
  if (actions === 0) {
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
  if (ctx.newVoice) {
    lines.push({ text: `New on Voice: "${ctx.newVoice.title}"`, link: `/voice/${ctx.newVoice.id}`, linkLabel: ctx.newVoice.type === 'petition' ? 'See the petition' : 'Read it', nudge: true });
  }

  if (s.iucn && IUCN_INFO[s.iucn.code]) {
    lines.push({ text: `On the IUCN Red List my kind is "${IUCN_INFO[s.iucn.code].label}". ${IUCN_INFO[s.iucn.code].plain}`, link: `/buddy/${s.slug}`, linkLabel: 'My page' });
  }
  lines.push({ text: 'Share me with a friend, and they can meet a buddy of their own.', link: `/buddy/${s.slug}`, linkLabel: 'Share me' });
  return lines;
}
