import { emptyVoiceItem } from 'src/app/models/VoiceItem';
import { voiceHighlights } from './voice-highlights.component';

describe('From Voice on the home page', () => {
  const item = (title: string, closesOn = '') => ({ ...emptyVoiceItem(), title, summary: 's', closesOn });

  it('shows the newest three open items, leaving closed petitions out', () => {
    const now = new Date('2026-12-07T06:00:00Z');
    const items = [item('a'), item('closed', '2026-12-01'), item('b'), item('c', '2026-12-31'), item('d')];
    expect(voiceHighlights(items, now).map((i) => i.title)).toEqual(['a', 'b', 'c']);
    expect(voiceHighlights([], now)).toEqual([]);
  });
});
