import { storyOfTheWeek, emptyStoryAnswers, storyByline, storyProblems, sourceLabel, buddyDayOfMonth, buddyDayOnDate, isAboutKind, storyAboutKind, welcomeLine, buddyMotion, buddyShareText, careIdeas, companionLines, daysTogether, groupNoun, isTogetherMilestone, milestoneLine, nextBuddyDay } from './Buddy';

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

  it('welcomes the member back by how long it has been', () => {
    expect(welcomeLine('Asha', 'Cheetah', null, 9)).toBe("Hi Asha! I'm your Cheetah. No one else on WIOF has me.");
    expect(welcomeLine('Asha', 'Cheetah', 0, 9)).toBe('Hello again, Asha! Back for more? I like that.');
    expect(welcomeLine('Asha', 'Cheetah', 1, 9)).toBe("Good morning, Asha! Welcome back. I'm so happy to see you.");
    expect(welcomeLine('Asha', 'Cheetah', 1, 14)).toContain('Good afternoon, Asha!');
    expect(welcomeLine('Asha', 'Cheetah', 1, 19)).toContain('Good evening, Asha!');
    expect(welcomeLine('', 'Cheetah', 1, 2)).toBe("Hello! Welcome back. I'm so happy to see you.");
    expect(welcomeLine('Asha', 'Cheetah', 3, 9)).toBe("Welcome back, Asha! It's been 3 days. I missed you.");
    expect(welcomeLine('Asha', 'Cheetah', 12, 9)).toBe("Asha, you're back! It's been 12 days, and I missed you a lot.");
    expect(welcomeLine('', 'Cheetah', 45, 9)).toBe("You came back! It's been 45 days. I'm still here, and so glad you are too.");
  });

  it('puts the hello first in the companion', () => {
    const s = { commonName: 'Cheetah', group: 'Mammal', element: 'earth', slug: 'cheetah' } as any;
    expect(companionLines(s, { firstName: 'Asha', welcome: { gapDays: 3, hour: 9 } })[0].text).toBe("Welcome back, Asha! It's been 3 days. I missed you.");
    expect(companionLines(s, { firstName: 'Asha' })[0].text).toBe("Hi Asha! I'm your Cheetah. No one else on WIOF has me.");
  });

  it('finds stories about its own species only', () => {
    const cheetah = { commonName: 'Cheetah', scientificName: 'Acinonyx jubatus' };
    expect(isAboutKind(cheetah, { title: 'Project Cheetah at four years: what the evidence shows' })).toBe(true);
    expect(isAboutKind(cheetah, { title: 'Four cubs born at Kuno', text: 'Four cheetah cubs were born...' })).toBe(true);
    expect(isAboutKind(cheetah, { title: 'Cheetahs return' })).toBe(true);
    expect(isAboutKind(cheetah, { title: 'Acinonyx jubatus in Kuno' })).toBe(true);
    expect(isAboutKind(cheetah, { title: 'Cheetahland tourism' })).toBe(false);
    const bee = { commonName: 'Western Honey Bee', scientificName: 'Apis mellifera' };
    expect(isAboutKind(bee, { title: 'Are honey bees actually that significant?' })).toBe(false);
    expect(isAboutKind(bee, { title: 'The western honey-bee in winter' })).toBe(true);
    const badger = { commonName: 'Honey Badger', scientificName: 'Mellivora capensis' };
    expect(isAboutKind(badger, { title: 'Are honey bees actually that significant?' })).toBe(false);
    const amur = { commonName: 'Siberian (Amur) Tiger', scientificName: 'Panthera tigris altaica' };
    expect(isAboutKind(amur, { title: 'A Siberian (Amur) Tiger is seen' })).toBe(true);
    expect(isAboutKind(amur, { title: 'World Tiger Day' })).toBe(false);
  });

  it('picks the newest story about its kind not yet opened', () => {
    const cheetah = { commonName: 'Cheetah', scientificName: 'Acinonyx jubatus' };
    const stories = [
      { id: 'blog:1', kind: 'blog' as const, title: 'Project Cheetah at four years', link: '/element/earth/blog/x', date: 100 },
      { id: 'news:2', kind: 'news' as const, title: 'Four cheetah cubs born at Kuno', link: '/home', fragment: 'this-week', date: 200 },
      { id: 'blog:3', kind: 'blog' as const, title: 'Rooftop solar', link: '/element/energy/blog/y', date: 300 }
    ];
    expect(storyAboutKind(cheetah, stories)!.id).toBe('news:2');
    expect(storyAboutKind(cheetah, stories, new Set(['news:2']))!.id).toBe('blog:1');
    expect(storyAboutKind(cheetah, stories, new Set(['news:2', 'blog:1']))).toBeNull();
  });

  it('tells a story line with somewhere to go', () => {
    const s = { commonName: 'Cheetah', group: 'Mammal', element: 'earth', slug: 'cheetah' } as any;
    const blog = companionLines(s, { firstName: '', kindStory: { id: 'blog:1', kind: 'blog', title: 'Project Cheetah at four years', link: '/element/earth/blog/x' } });
    const line = blog.find((l) => l.storyId === 'blog:1')!;
    expect(line.text).toBe('WIOF has a story about my kind: "Project Cheetah at four years". Shall we read it?');
    expect(line.link).toBe('/element/earth/blog/x');
    const news = companionLines(s, { firstName: '', kindStory: { id: 'news:2', kind: 'news', title: 'Four cheetah cubs born at Kuno', link: '/home', fragment: 'this-week' } });
    expect(news.find((l) => l.storyId === 'news:2')!.fragment).toBe('this-week');
  });

  it('knows which date is its special day', () => {
    const tiger = { days: [{ id: 't', name: 'International Tiger Day', when: { month: 7, day: 29 }, founder: '', url: '' }] };
    expect(buddyDayOnDate(tiger, new Date(2027, 6, 29))!.id).toBe('t');
    expect(buddyDayOnDate(tiger, new Date(2027, 6, 28))).toBeNull();
    const pangolin = { days: [{ id: 'p', name: 'World Pangolin Day', when: { month: 2, weekday: 6, nth: 3 }, founder: '', url: '' }] };
    expect(buddyDayOnDate(pangolin, new Date(2027, 1, 20))!.id).toBe('p');
    expect(buddyDayOnDate(pangolin, new Date(2027, 1, 19))).toBeNull();
    expect(buddyDayOnDate({ days: null }, new Date(2027, 2, 3))!.id).toBe('world-wildlife-day');
  });

  it('checks a buddy story the way the server does', () => {
    const a = emptyStoryAnswers();
    expect(Object.keys(storyProblems(a, false))).toEqual([]);
    expect(Object.keys(storyProblems(a, true))).toEqual(['home', 'food', 'threat', 'help']);
    a.home = { text: 'It lives in the high mountains of New Zealand.', source: 'en.wikipedia.org/wiki/Kea' };
    expect(storyProblems(a, false).home).toContain('full web link');
    a.home.source = 'https://en.wikipedia.org/wiki/Kea';
    expect(storyProblems(a, true).home).toBeUndefined();
    a.food = { text: 'Roots', source: 'https://a.org' };
    expect(storyProblems(a, true).food).toContain('at least 30');
    expect(sourceLabel('https://www.iucnredlist.org/species/1')).toBe('iucnredlist.org');
    expect(storyByline('Asha')).toBe('Researched by Asha, a WIOF member');
    expect(storyByline(null)).toBe('Researched by a WIOF member');
  });

  it('nudges about its story only when there is something to do', () => {
    const s = { commonName: 'Kea', group: 'Bird', element: 'air', slug: 'kea' } as any;
    const texts = (ctx: any) => companionLines(s, { firstName: '', ...ctx }).map((l) => l.text);
    expect(texts({ story: { status: 'none' }, daysTogether: 0 }).some((t) => /write my story/.test(t))).toBeFalse();
    expect(texts({ story: { status: 'none' }, daysTogether: 2 })).toContain('Shall we write my story together? Four short questions, with a link for each answer.');
    expect(texts({ story: { status: 'draft' } })).toContain('Your story about me is saved. Shall we finish it?');
    expect(texts({ story: { status: 'submitted' } })).toContain("My story is with WIOF for checking. I can't wait to see it!");
    expect(texts({ story: { status: 'published', fresh: true } })).toContain('Our story is published on WIOF! Thank you for telling it.');
    expect(texts({ story: { status: 'published', fresh: false } }).some((t) => /published/.test(t))).toBeFalse();
  });

  describe('storyOfTheWeek', () => {
    const stories = [{ slug: 'snow-leopard' }, { slug: 'golden-jackal' }, { slug: 'white-tailed-eagle' }];

    it('is empty without stories', () => {
      expect(storyOfTheWeek([], new Date(2027, 0, 4))).toBeNull();
    });

    it('stays the same from Monday to Sunday and changes the next Monday', () => {
      const mon = storyOfTheWeek(stories, new Date(2027, 0, 4)); // a Monday
      expect(storyOfTheWeek(stories, new Date(2027, 0, 10))).toBe(mon); // Sunday
      expect(storyOfTheWeek(stories, new Date(2027, 0, 11))).not.toBe(mon); // next Monday
    });

    it('does not depend on the order the stories arrive in', () => {
      const d = new Date(2027, 1, 17);
      expect(storyOfTheWeek([...stories].reverse(), d)!.slug).toBe(storyOfTheWeek(stories, d)!.slug);
    });

    it('takes every story in turn', () => {
      const seen = new Set<string>();
      for (let w = 0; w < 3; w++) seen.add(storyOfTheWeek(stories, new Date(2027, 0, 4 + 7 * w))!.slug);
      expect(seen.size).toBe(3);
    });
  });
});
