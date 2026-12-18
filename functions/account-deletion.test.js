/**
 * Unit tests for account-deletion.js. No emulator needed:
 *   npm run test:functions
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { OWNED_BY_USER_ID, AccountDeletionError, signedInRecently, deleteAccountData } = require('./account-deletion');

const FieldValue = { delete: () => '__delete__' };

/** A small in-memory Firestore: collection().doc(), where('f','==',v).limit(n).get(), batch(). */
function fakeDb(seed) {
  const data = {};
  for (const [name, docs] of Object.entries(seed)) data[name] = new Map(Object.entries(docs).map(([id, d]) => [id, { ...d }]));
  const col = (name) => data[name] || (data[name] = new Map());
  const ref = (name, id) => ({
    id,
    get: async () => ({ id, exists: col(name).has(id), data: () => ({ ...col(name).get(id) }) }),
    delete: async () => col(name).delete(id),
    _update: (d) => {
      const next = { ...col(name).get(id) };
      for (const [k, v] of Object.entries(d)) (v === '__delete__' ? delete next[k] : (next[k] = v));
      col(name).set(id, next);
    }
  });
  const query = (name, field, value, max = Infinity) => ({
    limit: (n) => query(name, field, value, n),
    get: async () => {
      const docs = [...col(name).entries()].filter(([, d]) => d[field] === value).slice(0, max).map(([id]) => ({ id, ref: ref(name, id) }));
      return { docs, size: docs.length, empty: docs.length === 0 };
    }
  });
  return {
    data,
    collection: (name) => ({ doc: (id) => ref(name, id), where: (f, _op, v) => query(name, f, v) }),
    batch: () => {
      const ops = [];
      return {
        delete: (r) => ops.push(() => r.delete()),
        update: (r, d) => ops.push(() => r._update(d)),
        commit: async () => { for (const op of ops) await op(); }
      };
    }
  };
}

const seed = () => {
  const s = {
    users: { u1: { email: 'asha@example.com' }, u2: { email: 'ben@example.com' } },
    user_metrics: { u1: { blogsRead: 3 }, u2: { blogsRead: 1 } },
    passport_holders: { u1: { issuedAt: 1 } },
    admins: { a1: {} },
    email_sent: { welcome_u1: { type: 'signup' }, welcome_u2: { type: 'signup' } },
    Subscriptions: { s1: { email: 'asha@example.com' }, s2: { email: 'ben@example.com' } },
    Polls: { p1: { email: 'asha@example.com', ip4: '1.2.3.4', answer: 'B' }, p2: { email: 'ben@example.com', answer: 'A' } }
  };
  for (const name of OWNED_BY_USER_ID) s[name] = { [`${name}-1`]: { userId: 'u1' }, [`${name}-2`]: { userId: 'u2' } };
  return s;
};

const deps = (calls) => ({
  FieldValue,
  releaseBuddy: async (_db, uid) => { calls.push(['buddy', uid]); return 1; },
  deleteStoriesOf: async (_db, uid) => { calls.push(['story', uid]); return true; },
  deleteAvatars: async (uid) => { calls.push(['photos', uid]); return 2; }
});

describe('signedInRecently', () => {
  const now = 1_800_000_000_000;
  it('accepts a sign-in in the last ten minutes and refuses an older one', () => {
    assert.equal(signedInRecently(now / 1000 - 60, now), true);
    assert.equal(signedInRecently(now / 1000 - 11 * 60, now), false);
    assert.equal(signedInRecently(undefined, now), false);
  });
});

describe('deleteAccountData', () => {
  it("removes everything of the member's and nothing of anyone else's", async () => {
    const db = fakeDb(seed());
    const calls = [];
    const counts = await deleteAccountData(db, 'u1', 'Asha@Example.com ', deps(calls));

    for (const name of OWNED_BY_USER_ID) {
      assert.deepEqual([...db.data[name].keys()], [`${name}-2`], name);
      assert.equal(counts[name], 1, name);
    }
    assert.equal(db.data.users.has('u1'), false);
    assert.equal(db.data.users.has('u2'), true);
    assert.deepEqual([...db.data.email_sent.keys()], ['welcome_u2']);
    assert.equal(db.data.user_metrics.has('u1'), false);
    assert.equal(db.data.passport_holders.has('u1'), false);
    assert.deepEqual([...db.data.Subscriptions.keys()], ['s2']);
    assert.deepEqual(calls, [['buddy', 'u1'], ['story', 'u1'], ['photos', 'u1']]);
    assert.equal(counts.photos, 2);
  });

  it('keeps poll votes counted but takes the email and IP address off them', async () => {
    const db = fakeDb(seed());
    const counts = await deleteAccountData(db, 'u1', 'asha@example.com', deps([]));
    assert.deepEqual(db.data.Polls.get('p1'), { answer: 'B' });
    assert.equal(db.data.Polls.get('p2').email, 'ben@example.com');
    assert.equal(counts.pollVotesAnonymised, 1);
  });

  it('can run again after being cut off part-way', async () => {
    const db = fakeDb(seed());
    await deleteAccountData(db, 'u1', 'asha@example.com', deps([]));
    const again = await deleteAccountData(db, 'u1', 'asha@example.com', deps([]));
    assert.equal(again.activity_log, 0);
    assert.equal(again.Subscriptions, 0);
  });

  it('works for a member with no email on their account', async () => {
    const db = fakeDb(seed());
    const counts = await deleteAccountData(db, 'u1', null, deps([]));
    assert.equal(counts.Subscriptions, 0);
    assert.equal(db.data.Subscriptions.size, 2);
  });

  it('refuses an admin account', async () => {
    const db = fakeDb(seed());
    await assert.rejects(deleteAccountData(db, 'a1', 'admin@example.com', deps([])), (e) => e instanceof AccountDeletionError && e.code === 'failed-precondition');
  });
});
