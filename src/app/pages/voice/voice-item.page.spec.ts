import { emptyVoiceItem } from 'src/app/models/VoiceItem';
import { moreFromVoice } from './voice-item.page';

describe('More from Voice', () => {
  const item = (id: string, element = '', closesOn = '') => ({ ...emptyVoiceItem(), id, title: id, summary: 's', element, closesOn });

  it('suggests other open items, the same element first, at most three', () => {
    const now = new Date('2026-12-07T06:00:00Z');
    const current = item('me', 'water');
    const items = [current, item('air1', 'air'), item('water1', 'water'), item('closed', 'water', '2026-12-01'), item('earth1', 'earth'), item('water2', 'water')];
    expect(moreFromVoice(current, items, now).map((i) => i.id)).toEqual(['water1', 'water2', 'air1']);
    expect(moreFromVoice(item('x'), [item('x')], now)).toEqual([]);
  });
});
