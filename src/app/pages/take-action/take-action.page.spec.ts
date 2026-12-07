import { ActionItem } from 'src/app/models/ActionItem';
import { actionsForElements } from './take-action.page';

const action = (id: string, elementIds: string[], isFeatured = false) => ({ id, title: id, elementIds, isFeatured } as unknown as ActionItem);

describe('Take Action: picked for your elements', () => {
  const actions = [
    action('w1', ['water']),
    action('w2', ['water'], true),
    action('w3', ['water']),
    action('e1', ['earth']),
    action('we', ['water', 'earth']),
    action('a1', ['air'])
  ];

  it('takes turns across the elements, featured first, each action once', () => {
    expect(actionsForElements(actions, ['water', 'earth'], new Set()).map((a) => a.id)).toEqual(['w2', 'e1', 'w1', 'we']);
  });

  it('leaves out what the member has already done', () => {
    expect(actionsForElements(actions, ['water'], new Set(['w2', 'w1'])).map((a) => a.id)).toEqual(['w3', 'we']);
  });

  it('stops at the limit, and returns nothing without elements', () => {
    expect(actionsForElements(actions, ['water', 'earth', 'air'], new Set(), 2).length).toBe(2);
    expect(actionsForElements(actions, [], new Set())).toEqual([]);
  });
});
