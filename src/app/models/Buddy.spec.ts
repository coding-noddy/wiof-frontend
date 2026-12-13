import { buddyMotion, buddyShareText, careIdeas, companionLines, groupNoun } from './Buddy';

describe('WIOF Buddy wording', () => {
  it('uses the agreed share line', () => {
    expect(buddyShareText('Indian Pangolin')).toBe("Meet my WIOF Buddy, the Indian Pangolin. It's in my care, and no one else on WIOF has it.");
  });

  it('moves each group its own way', () => {
    expect(['Bird', 'Mammal', 'Reptile', 'Amphibian', 'Fish', 'Invertebrate', 'Other'].map(buddyMotion))
      .toEqual(['flutter', 'peek', 'slide', 'hop', 'swim', 'bob', 'bob']);
  });

  it('says "an" before a vowel sound', () => {
    expect(groupNoun('Amphibian')).toBe('an amphibian');
    expect(groupNoun('Invertebrate')).toBe('an invertebrate');
    expect(groupNoun('Bird')).toBe('a bird');
  });

  it("links care ideas to real pages, and never claims to save the animal", () => {
    const ideas = careIdeas({ commonName: 'Sarus Crane', element: 'air', wikipediaUrl: 'https://en.wikipedia.org/wiki/Sarus_crane' });
    expect(ideas.map((i) => i.link)).toEqual(['https://en.wikipedia.org/wiki/Sarus_crane', '/element/air/take-action', undefined]);
    const text = ideas.map((i) => `${i.title} ${i.text}`).join(' ').toLowerCase();
    expect(text).not.toMatch(/save|protect|adopt|donat/);
  });

  it('leaves out the Wikipedia idea when there is no article', () => {
    expect(careIdeas({ commonName: 'X', element: 'earth', wikipediaUrl: null })[0].title).toBe('Do one Earth action');
  });

  it("greets the member, adds the Red List line when known, and never claims to save the animal", () => {
    const lines = companionLines({ commonName: 'Indian Pangolin', group: 'Mammal', element: 'earth', iucn: { code: 'EN', label: 'Endangered', source: 'Wikidata' } }, 'Asha');
    expect(lines[0]).toBe("Hi Asha! I'm your Indian Pangolin. No one else on WIOF has me.");
    expect(lines[1]).toContain('"Endangered"');
    expect(lines.join(' ').toLowerCase()).not.toMatch(/you (are )?sav|protect(ing)? me|adopt|donat/);
    expect(companionLines({ commonName: 'Olm', group: 'Amphibian', element: 'water', iucn: null }, '')[0]).toBe("Hi! I'm your Olm. No one else on WIOF has me.");
  });
});
