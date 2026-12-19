/**
 * Unit tests for buddy.js. No emulator needed:
 *   npm run test:functions
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { assignBuddy, releaseBuddy, buddyMeta, buddyShown, PoolEmptyError } = require('./buddy');

const FieldValue = { serverTimestamp: () => 'now' };

/** A small in-memory Firestore: collections of plain objects, queries, and transactions. */
function fakeDb(seed) {
  const data = {};
  for (const [name, docs] of Object.entries(seed)) data[name] = new Map(Object.entries(docs).map(([id, d]) => [id, { ...d }]));
  const col = (name) => data[name] || (data[name] = new Map());
  const snap = (name, id) => {
    const d = col(name).get(id);
    return { id, exists: d !== undefined, data: () => (d === undefined ? undefined : { ...d }) };
  };
  const ref = (name, id) => ({
    _name: name, id,
    get: async () => snap(name, id),
    set: async (d) => col(name).set(id, { ...d }),
    update: async (d) => col(name).set(id, { ...col(name).get(id), ...d })
  });
  const query = (name, filters = [], order = null, max = Infinity) => ({
    where: (f, op, v) => query(name, [...filters, [f, op, v]], order, max),
    orderBy: (f) => query(name, filters, f, max),
    limit: (n) => query(name, filters, order, n),
    get: async () => {
      const ops = { '==': (a, b) => a === b, '>=': (a, b) => a >= b, '<': (a, b) => a < b };
      let rows = [...col(name).entries()].filter(([, d]) => filters.every(([f, op, v]) => ops[op](d[f], v)));
      if (order) rows.sort((a, b) => a[1][order] - b[1][order]);
      rows = rows.slice(0, max);
      return { docs: rows.map(([id]) => snap(name, id)) };
    }
  });
  return {
    data,
    collection: (name) => ({ doc: (id) => ref(name, id), ...query(name) }),
    runTransaction: async (fn) => {
      const writes = [];
      const t = {
        get: async (r) => snap(r._name, r.id),
        create: (r, d) => { if (col(r._name).has(r.id)) throw new Error('already exists'); writes.push(() => col(r._name).set(r.id, { ...d })); },
        update: (r, d) => writes.push(() => col(r._name).set(r.id, { ...col(r._name).get(r.id), ...d })),
        delete: (r) => writes.push(() => col(r._name).delete(r.id))
      };
      const result = await fn(t);
      writes.forEach((w) => w());
      return result;
    }
  };
}

const species = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${i}`, { isActive: true, claimed: false, rand: i / n, element: 'air' }]));
const users = (...ids) => Object.fromEntries(ids.map((id) => [id, { uid: id }]));

describe('assignBuddy', () => {
  it('gives a member an unclaimed species and records the claim', async () => {
    const db = fakeDb({ buddy_species: species(3), users: users('u1') });
    const r = await assignBuddy(db, 'u1', { FieldValue, random: () => 0.5 });
    assert.equal(r.isNew, true);
    assert.equal(db.data.buddy_claims.get(r.slug).uid, 'u1');
    assert.equal(db.data.buddy_species.get(r.slug).claimed, true);
    assert.equal(db.data.users.get('u1').buddy.slug, r.slug);
    // The element goes on the profile, for the Buddy Keeper stamp.
    assert.equal(db.data.users.get('u1').buddy.element, 'air');
  });

  it('returns the same buddy when asked again', async () => {
    const db = fakeDb({ buddy_species: species(3), users: users('u1') });
    const a = await assignBuddy(db, 'u1', { FieldValue, random: () => 0.1 });
    const b = await assignBuddy(db, 'u1', { FieldValue, random: () => 0.9 });
    assert.equal(b.slug, a.slug);
    assert.equal(b.isNew, false);
    assert.equal(db.data.buddy_claims.size, 1);
  });

  it('never gives two members the same species', async () => {
    const db = fakeDb({ buddy_species: species(10), users: users(...Array.from({ length: 10 }, (_, i) => `u${i}`)) });
    const slugs = [];
    for (let i = 0; i < 10; i++) slugs.push((await assignBuddy(db, `u${i}`, { FieldValue, random: () => 0.42 })).slug);
    assert.equal(new Set(slugs).size, 10);
  });

  it('says so when the pool is empty', async () => {
    const db = fakeDb({ buddy_species: species(1), users: users('u1', 'u2') });
    await assignBuddy(db, 'u1', { FieldValue });
    await assert.rejects(assignBuddy(db, 'u2', { FieldValue }), PoolEmptyError);
  });

  it('wraps round when no species is after the random point', async () => {
    const db = fakeDb({ buddy_species: { a: { isActive: true, claimed: false, rand: 0.1 } }, users: users('u1') });
    const r = await assignBuddy(db, 'u1', { FieldValue, random: () => 0.99 });
    assert.equal(r.slug, 'a');
  });

  it('skips inactive species and species with a leftover claim', async () => {
    const db = fakeDb({
      buddy_species: { off: { isActive: false, claimed: false, rand: 0.5 }, stale: { isActive: true, claimed: false, rand: 0.6 }, ok: { isActive: true, claimed: false, rand: 0.7 } },
      buddy_claims: { stale: { uid: 'someone' } },
      users: users('u1')
    });
    const r = await assignBuddy(db, 'u1', { FieldValue, random: () => 0.5 });
    assert.equal(r.slug, 'ok');
  });

  it('refuses a member without a profile', async () => {
    const db = fakeDb({ buddy_species: species(2), users: {} });
    await assert.rejects(assignBuddy(db, 'ghost', { FieldValue }), /profile-missing/);
  });
});

describe('releaseBuddy', () => {
  it('frees the species so another member can get it', async () => {
    const db = fakeDb({ buddy_species: species(1), users: users('u1', 'u2') });
    const { slug } = await assignBuddy(db, 'u1', { FieldValue });
    assert.equal(await releaseBuddy(db, 'u1'), 1);
    assert.equal(db.data.buddy_claims.has(slug), false);
    assert.equal(db.data.buddy_species.get(slug).claimed, false);
    assert.equal((await assignBuddy(db, 'u2', { FieldValue })).slug, slug);
  });

  it('does nothing for a member without a buddy, and is safe to run twice', async () => {
    const db = fakeDb({ buddy_species: species(1), users: users('u1') });
    assert.equal(await releaseBuddy(db, 'u1'), 0);
    await assignBuddy(db, 'u1', { FieldValue });
    assert.equal(await releaseBuddy(db, 'u1'), 1);
    assert.equal(await releaseBuddy(db, 'u1'), 0);
  });
});

describe('a species switched off after someone got it', () => {
  it('stays shown and theirs, and goes to nobody else once they leave', async () => {
    const db = fakeDb({ buddy_species: species(1), users: users('u1', 'u2') });
    const { slug } = await assignBuddy(db, 'u1', { FieldValue });
    const s = db.data.buddy_species.get(slug);
    db.data.buddy_species.set(slug, { ...s, isActive: false });
    assert.equal(buddyShown(db.data.buddy_species.get(slug)), true);
    assert.deepEqual(await assignBuddy(db, 'u1', { FieldValue }), { slug, isNew: false });
    assert.equal(await releaseBuddy(db, 'u1'), 1);
    assert.equal(buddyShown(db.data.buddy_species.get(slug)), false);
    await assert.rejects(assignBuddy(db, 'u2', { FieldValue }), PoolEmptyError);
  });
});

describe('buddyMeta', () => {
  it('names the species, never the member, and uses only a Storage image', () => {
    const m = buddyMeta({ commonName: 'Indian Pangolin', photo: { og: 'https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg' } }, 'fallback');
    assert.equal(m.title, 'Indian Pangolin, a WIOF Buddy');
    assert.match(m.description, /no one else on WIOF has it/);
    assert.equal(m.imageUrl, 'https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg');
    assert.equal(buddyMeta({ commonName: 'X', photo: { og: 'https://evil.example/a.jpg' } }, 'fallback').imageUrl, 'fallback');
  });
});
