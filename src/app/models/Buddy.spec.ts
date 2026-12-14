import { buddyDayOfMonth, buddyMotion, buddyShareText, careIdeas, companionLines, daysTogether, groupNoun, isTogetherMilestone, milestoneLine, nextBuddyDay } from './Buddy';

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

  it('counts whole days together from the reveal, in local time', () => {
    expect(daysTogether(new Date(2026, 11, 14, 23, 50), new Date(2026, 11, 15, 0, 10))).toBe(1);
    expect(daysTogether(new Date(2026, 11, 14, 8, 0), new Date(2026, 11, 14, 22, 0))).toBe(0);
    expect(daysTogether(new Date(2026, 0, 1), new Date(2027, 0, 1))).toBe(365);
    expect(daysTogether(null)).toBeUndefined();
  });

  it('marks a week, a month, round numbers and years', () => {
    expect([1, 7, 8, 30, 50, 100, 365, 730, 731].filter(isTogetherMilestone)).toEqual([7, 30, 50, 100, 365, 730]);
    expect(milestoneLine(30)).toBe('Today is our 30th day together. Thank you for looking after my kind!');
    expect(milestoneLine(7)).toBe('Today is our 7th day together. Thank you for looking after my kind!');
    expect(milestoneLine(730)).toBe("Today it's two years since we met. Thank you for looking after my kind!");
  });

  it('says how long we have been together, and celebrates milestones near the top', () => {
    const s = { commonName: 'Gharial', group: 'Reptile', element: 'water', iucn: null, slug: 'gharial' } as any;
    const plain = companionLines(s, { firstName: 'Asha', daysTogether: 12 }).map((l) => l.text);
    expect(plain).toContain("We've been together 12 days. I'm glad it's you.");
    const day30 = companionLines(s, { firstName: 'Asha', daysTogether: 30 });
    expect(day30[1].text).toContain('30th day together');
    expect(day30.map((l) => l.text).join(' ')).not.toContain("We've been together");
    expect(companionLines(s, { firstName: 'Asha', daysTogether: 0 }).map((l) => l.text).join(' ')).not.toContain('together');
  });

  it('points the action nudge at the Buddy Keeper stamp until it is earned', () => {
    const s = { commonName: 'Gharial', group: 'Reptile', element: 'water', iucn: null, slug: 'gharial' } as any;
    const keeper = (done: number) => companionLines(s, { firstName: '', elementActions: done, keeper: { name: 'Buddy Keeper', target: 3, done } });
    expect(keeper(0).map((l) => l.text)).toContain("Take a Water action on 3 different days, and we'll earn the Buddy Keeper stamp together.");
    expect(keeper(2).map((l) => l.text)).toContain("Take a Water action on 1 more day, and we'll earn the Buddy Keeper stamp together.");
    const earned = companionLines(s, { firstName: '', elementActions: 4, keeper: null }).map((l) => l.text);
    expect(earned).toContain("You've done 4 Water actions. Shall we find another?");
  });

  it('works out special days like the server (fixed dates and weekday rules)', () => {
    expect(buddyDayOfMonth({ month: 2, weekday: 6, nth: 3 }, 2027)).toBe(20);
    expect(buddyDayOfMonth({ month: 5, weekday: 3, nth: -1 }, 2026)).toBe(27);
    expect(buddyDayOfMonth({ month: 9, weekday: 6, nth: 1 }, 2027)).toBe(4);
    expect(buddyDayOfMonth({ month: 2, day: 30 }, 2027)).toBeNull();
  });

  it('finds the next special day, its own or World Wildlife Day', () => {
    const tiger = { days: [{ id: 'international-tiger-day', name: 'International Tiger Day', when: { month: 7, day: 29 }, founder: 'x', url: 'https://x' }] };
    const soon = nextBuddyDay(tiger, new Date(2027, 6, 24, 15, 0))!;
    expect(soon.day.id).toBe('international-tiger-day');
    expect(soon.inDays).toBe(5);
    expect(nextBuddyDay(tiger, new Date(2027, 6, 29, 23, 0))!.inDays).toBe(0);
    expect(nextBuddyDay(tiger, new Date(2027, 6, 30))!.date.getFullYear()).toBe(2028);
    expect(nextBuddyDay({}, new Date(2027, 2, 1))!.day.id).toBe('world-wildlife-day');
  });

  it('celebrates its special day first, and mentions it in the week before', () => {
    const s = { commonName: 'Bengal Tiger', group: 'Mammal', element: 'earth', iucn: null, slug: 'bengal-tiger' } as any;
    const today = companionLines(s, { firstName: 'Asha', buddyDay: { name: 'International Tiger Day', inDays: 0, date: '29 July', isDefault: false } });
    expect(today[1].text).toBe('Today is International Tiger Day, my special day! Thank you for being here.');
    const week = companionLines(s, { firstName: 'Asha', buddyDay: { name: 'International Tiger Day', inDays: 5, date: '29 July', isDefault: false } });
    expect(week[1].text).toBe('My special day is in 5 days: International Tiger Day, 29 July. Come and see me then!');
    const wild = companionLines(s, { firstName: '', buddyDay: { name: 'World Wildlife Day', inDays: 0, date: '3 March', isDefault: true } });
    expect(wild[1].text).toContain('a day for every wild animal, me included');
  });
});
