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
    const pangolin = { slug: 'indian-pangolin', commonName: 'Indian Pangolin', group: 'Mammal' as const, element: 'earth' as const, iucn: { code: 'EN' as const, label: 'Endangered', source: 'Wikidata' } };
    const lines = companionLines(pangolin, { firstName: 'Asha' });
    expect(lines[0].text).toBe("Hi Asha! I'm your Indian Pangolin. No one else on WIOF has me.");
    expect(lines[1].text).toContain('"Endangered"');
    expect(lines.some((l) => l.nudge)).toBeFalse();
    expect(lines.map((l) => l.text).join(' ').toLowerCase()).not.toMatch(/you (are )?sav|protect(ing)? me|adopt|donat/);
    expect(companionLines({ ...pangolin, slug: 'olm', commonName: 'Olm', group: 'Amphibian', element: 'water', iucn: null }, { firstName: '' })[0].text)
      .toBe("Hi! I'm your Olm. No one else on WIOF has me.");
  });

  it('nudges from what the member has really done, most useful first', () => {
    const kea = { slug: 'kea', commonName: 'Kea', group: 'Bird' as const, element: 'air' as const, iucn: null };
    const lines = companionLines(kea, {
      firstName: 'Ravi',
      nextStep: { title: 'Watch a video', link: '/element/air/videos' },
      elementActions: 0,
      streak: 3,
      newStamp: { name: 'Good Watch' },
      newVoice: { id: 'v1', title: 'Save the wetlands', type: 'petition' }
    });
    expect(lines.map((l) => l.text)).toEqual([
      "Hi Ravi! I'm your Kea. No one else on WIOF has me.",
      "Your next first step: watch a video. I'll be right here.",
      "You haven't tried an Air action yet. Birds like me would love that.",
      "New in your Planet Passport: the Good Watch stamp. Let's go and look!",
      '3 days in a row on WIOF. I love seeing you here.',
      'New on Voice: "Save the wetlands"',
      'Share me with a friend, and they can meet a buddy of their own.'
    ]);
    expect(lines[2].link).toBe('/element/air/take-action');
    expect(lines[5]).toEqual(jasmine.objectContaining({ link: '/voice/v1', linkLabel: 'See the petition' }));
    expect(companionLines({ ...kea, element: 'water' }, { firstName: '', elementActions: 1 })[1].text).toBe("You've done 1 Water action. Shall we find another?");
    expect(companionLines({ ...kea, element: 'water' }, { firstName: '', elementActions: 0 })[1].text).toContain('a Water action');
    expect(companionLines(kea, { firstName: '', streak: 1 }).some((l) => /in a row/.test(l.text))).toBeFalse();
  });
});
