import { Subject } from 'rxjs';
import { GameResult, GameScoresService, PENDING_KEY } from './game-scores.service';

const RESULT: GameResult = { total: 61, grade: 'B', economics: 15, marketing: 14, sustainability: 12, people: 20, guardrails: 0 };
const asha = { uid: 'asha', email: 'asha@example.com', displayName: 'Asha' } as never;
const ben = { uid: 'ben', email: 'ben@example.com', displayName: null } as never;

describe('GameScoresService', () => {
  let saved: Record<string, any>;
  let fail: string | null;
  let user$: Subject<any>;
  const settle = () => new Promise((r) => setTimeout(r));
  const waiting = () => JSON.parse(localStorage.getItem(PENDING_KEY) || '[]').length;
  const make = () => {
    user$ = new Subject();
    const db = {
      collection: () => ({
        doc: (id: string) => ({
          set: async (d: any) => {
            if (fail) throw { code: fail };
            saved[id] = d;
          }
        })
      })
    };
    const service = new GameScoresService(db as never, { currentUser$: user$ } as never);
    service.start();
    return service;
  };

  beforeEach(() => {
    saved = {};
    fail = null;
    localStorage.removeItem(PENDING_KEY);
  });
  afterEach(() => localStorage.removeItem(PENDING_KEY));

  it('saves a signed-in player at once, with their email', async () => {
    const id = make().record(RESULT, asha);
    await settle();
    expect(saved[`asha_${id}`]).toEqual(jasmine.objectContaining({ userId: 'asha', email: 'asha@example.com', total: 61, grade: 'B' }));
    expect(waiting()).toBe(0);
  });

  it('keeps games played signed out, and gives them to the next sign-in once', async () => {
    const service = make();
    service.record(RESULT, null);
    service.record(RESULT, null);
    expect(waiting()).toBe(2);
    user$.next(asha);
    await settle();
    expect(Object.values(saved).map((s) => s.userId)).toEqual(['asha', 'asha']);
    user$.next(null);
    user$.next(ben);
    await settle();
    expect(Object.keys(saved).length).toBe(2);
  });

  it("never gives one member's unsaved game to another on the same device", async () => {
    fail = 'unavailable';
    const service = make();
    service.record(RESULT, asha);
    await settle();
    fail = null;
    user$.next(ben);
    await settle();
    expect(saved).toEqual({});
    user$.next(asha);
    await settle();
    expect(Object.keys(saved).length).toBe(1);
  });

  it('stops retrying a score the server already has, and drops games older than 30 days', async () => {
    fail = 'permission-denied';
    make().record(RESULT, asha);
    await settle();
    expect(waiting()).toBe(0);
    fail = null;
    localStorage.setItem(PENDING_KEY, JSON.stringify([{ ...RESULT, id: 'old', uid: null, finishedAt: Date.now() - 31 * 86_400_000 }]));
    user$.next(ben);
    await settle();
    expect(saved).toEqual({});
  });
});
