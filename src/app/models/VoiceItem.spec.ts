import {
  VoiceItem,
  byNewestFirst,
  cleanVoiceItem,
  closingDay,
  daysLeft,
  daysLeftLabel,
  itemsForElements,
  emptyVoiceItem,
  isEmailAddress,
  isVoiceClosed,
  isWebLink,
  linkHost,
  voiceEmailText,
  voiceMailto,
  voiceProblems
} from './VoiceItem';

const item = (overrides: Partial<VoiceItem> = {}): VoiceItem => ({
  ...emptyVoiceItem(),
  title: 'Save the wetland',
  summary: 'It floods less with it.',
  ...overrides
});

describe('WIOF Voice items', () => {
  it('accepts only http(s) links to real-looking hosts, and names where they go', () => {
    expect(isWebLink('https://www.change.org/p/save')).toBeTrue();
    expect(isWebLink('http://example.org:8080/a?b=1#c')).toBeTrue();
    for (const bad of ['javascript:alert(1)', 'change.org/p/x', 'https://localhost/x', 'https://a.com/a b', 'data:text/html,hi', '', null]) {
      expect(isWebLink(bad)).withContext(String(bad)).toBeFalse();
    }
    expect(linkHost('https://www.change.org/p/save')).toBe('change.org');
    expect(linkHost('https://forms.gle/abc')).toBe('forms.gle');
    expect(linkHost('javascript:alert(1)')).toBe('');
  });

  it('accepts one plain email address, nothing that could add recipients or headers', () => {
    expect(isEmailAddress('commissioner@city.gov.in')).toBeTrue();
    for (const bad of ['a@b', 'a b@c.com', 'a@b.com?cc=x@y.com', 'a@b.com,c@d.com', '']) {
      expect(isEmailAddress(bad)).withContext(bad).toBeFalse();
    }
  });

  it('closes at the end of the closing day, India time', () => {
    const petition = item({ closesOn: '2026-12-31' });
    expect(isVoiceClosed(petition, new Date('2026-12-31T18:00:00Z'))).toBeFalse(); // 23:30 IST
    expect(isVoiceClosed(petition, new Date('2026-12-31T18:31:00Z'))).toBeTrue(); // 00:01 IST next day
    expect(isVoiceClosed(item({ closesOn: '' }), new Date('2099-01-01'))).toBeFalse();
    expect(closingDay(petition)?.getDate()).toBe(31);
    expect(closingDay(item())).toBeNull();
  });

  it('builds a mailto link with the subject and text filled in, line breaks as CRLF', () => {
    const link = voiceMailto({ emailTo: 'mayor@city.gov.in', emailSubject: 'Clean air & data', emailBody: 'Dear Mayor,\nPlease act.' });
    expect(link).toBe('mailto:mayor@city.gov.in?subject=Clean%20air%20%26%20data&body=Dear%20Mayor%2C%0D%0APlease%20act.');
    expect(voiceEmailText({ emailTo: 'mayor@city.gov.in', emailSubject: 'S', emailBody: 'B' })).toBe('To: mayor@city.gov.in\nSubject: S\n\nB');
  });

  it('lists what stops an item from being saved, in plain words', () => {
    expect(voiceProblems(item())).toEqual([]);
    expect(voiceProblems(item({ title: ' ', summary: '' })).length).toBe(2);
    expect(voiceProblems(item({ sourceUrl: 'www.x.com' }))).toEqual(['The source link must start with https://.']);
    const petition = item({ type: 'petition' });
    expect(voiceProblems(petition)).toEqual(['Say who runs the petition.', 'Choose how people sign: a link or an email.']);
    expect(voiceProblems({ ...petition, organiser: 'X', actionKind: 'link', actionUrl: 'https://change.org/p/x' })).toEqual([]);
    expect(voiceProblems({ ...petition, organiser: 'X', actionKind: 'email', emailTo: 'bad' }).length).toBe(3);
  });

  it('saves only the fields that belong to the type, trimmed', () => {
    const post = cleanVoiceItem(item({ title: ' T ', organiser: 'X', actionKind: 'link', actionUrl: 'https://a.com', closesOn: '2026-12-31' }));
    expect([post.title, post.organiser, post.actionKind, post.actionUrl, post.closesOn]).toEqual(['T', '', '', '', '']);
    const linkPetition = cleanVoiceItem(item({
      type: 'petition', organiser: 'X', actionKind: 'link', actionUrl: ' https://a.com ', emailTo: 'a@b.com', emailSubject: 'S', emailBody: 'B'
    }));
    expect([linkPetition.actionUrl, linkPetition.emailTo, linkPetition.emailSubject, linkPetition.emailBody]).toEqual(['https://a.com', '', '', '']);
    const halfImage = cleanVoiceItem(item({ imageName: 'x.webp', imageUrl: '' }));
    expect([halfImage.imageName, halfImage.imageUrl]).toEqual(['', '']);
  });

  it('sorts newest first, with unpublished drafts on top', () => {
    const old = item({ title: 'old', publishedAt: new Date('2026-01-01') });
    const recent = item({ title: 'recent', publishedAt: { toDate: () => new Date('2026-06-01') } });
    const draft = item({ title: 'draft' });
    expect([old, recent, draft].sort(byNewestFirst).map((i) => i.title)).toEqual(['draft', 'recent', 'old']);
  });

  it('counts the days a petition has left', () => {
    const petition = item({ closesOn: '2026-12-10' });
    expect(daysLeft(petition, new Date('2026-12-10T10:00:00+05:30'))).toBe(0);
    expect(daysLeft(petition, new Date('2026-12-09T10:00:00+05:30'))).toBe(1);
    expect(daysLeft(petition, new Date('2026-11-30T10:00:00+05:30'))).toBe(10);
    expect(daysLeft(petition, new Date('2026-12-11T10:00:00+05:30'))).toBeNull();
    expect(daysLeft(item(), new Date())).toBeNull();
    expect([daysLeftLabel(0), daysLeftLabel(1), daysLeftLabel(12)]).toEqual(['Last day', '1 day left', '12 days left']);
  });

  it('picks open items in the chosen elements, newest first', () => {
    const now = new Date('2026-12-07T06:00:00Z');
    const items = [
      item({ title: 'water1', element: 'water' }),
      item({ title: 'air', element: 'air' }),
      item({ title: 'closed', element: 'water', closesOn: '2026-12-01' }),
      item({ title: 'earth', element: 'earth' }),
      item({ title: 'water2', element: 'water' })
    ];
    expect(itemsForElements(items, ['water', 'earth'], now).map((i) => i.title)).toEqual(['water1', 'earth', 'water2']);
    expect(itemsForElements(items, [], now)).toEqual([]);
  });
});
