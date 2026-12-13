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
export function careIdeas(s: Pick<BuddySpecies, 'commonName' | 'element' | 'wikipediaUrl'>): { icon: string; title: string; text: string; link?: string; external?: boolean }[] {
  const element = ELEMENT_NAME[s.element];
  const ideas: { icon: string; title: string; text: string; link?: string; external?: boolean }[] = [];
  if (s.wikipediaUrl) {
    ideas.push({ icon: 'book-outline', title: 'Learn its story', text: `Where it lives, what it eats and what threatens it.`, link: s.wikipediaUrl, external: true });
  }
  ideas.push({ icon: 'leaf-outline', title: `Do one ${element} action`, text: `Small things that help the places its kind needs.`, link: `/element/${s.element}/take-action` });
  ideas.push({ icon: 'megaphone-outline', title: 'Speak up for it', text: `Share your buddy so more people meet the ${s.commonName}.` });
  return ideas;
}

/** What the buddy says on the home page, in turn. Never claims more than is true. */
export function companionLines(s: Pick<BuddySpecies, 'commonName' | 'group' | 'element' | 'iucn'>, firstName: string): string[] {
  const element = ELEMENT_NAME[s.element];
  const hi = firstName ? `Hi ${firstName}!` : 'Hi!';
  const lines = [
    `${hi} I'm your ${s.commonName}. No one else on WIOF has me.`,
    `Tried an ${element} action yet? Small steps help my kind.`,
    `Tap me to see my page and the ways to take care of me.`,
    `Share me with a friend and they can meet their own buddy.`
  ];
  if (s.iucn && IUCN_INFO[s.iucn.code]) {
    lines.splice(1, 0, `On the IUCN Red List my kind is "${IUCN_INFO[s.iucn.code].label}". ${IUCN_INFO[s.iucn.code].plain}`);
  }
  return lines;
}
