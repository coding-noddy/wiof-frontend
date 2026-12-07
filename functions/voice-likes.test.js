/**
 * Unit tests for voice-likes.js. No emulator needed:
 *   npm run test:functions
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { deleteLikesOf, likedItemId, recountLikes } = require('./voice-likes');

/** A tiny in-memory stand-in for the parts of Firestore these functions use. */
function fakeDb(likes) {
  const docs = { voice_likes: new Map(Object.entries(likes)), voice_like_counts: new Map() };
  const collection = (name) => ({
    doc: (id) => ({
      set: async (data) => docs[name].set(id, data),
      delete: async () => docs[name].delete(id)
    }),
    where: (field, op, value) => {
      const matching = () => [...docs[name].entries()].filter(([, d]) => d[field] === value);
      return {
        count: () => ({ get: async () => ({ data: () => ({ count: matching().length }) }) }),
        limit: (n) => ({
          get: async () => {
            const page = matching().slice(0, n).map(([id]) => ({ ref: { name, id } }));
            return { empty: page.length === 0, size: page.length, docs: page };
          }
        })
      };
    }
  });
  const db = {
    collection,
    batch: () => {
      const refs = [];
      return { delete: (ref) => refs.push(ref), commit: async () => refs.forEach((r) => docs[r.name].delete(r.id)) };
    }
  };
  return { db, docs };
}

const FieldValue = { serverTimestamp: () => 'now' };

describe('voice-likes', () => {
  it('finds the liked item from either side of the change, and rejects odd ids', () => {
    assert.equal(likedItemId(null, { itemId: 'abc' }), 'abc');
    assert.equal(likedItemId({ itemId: 'abc' }, null), 'abc');
    assert.equal(likedItemId(null, { itemId: '../x' }), null);
    assert.equal(likedItemId(null, null), null);
  });

  it('recounts from the likes themselves', async () => {
    const { db, docs } = fakeDb({ a_u1: { itemId: 'a' }, a_u2: { itemId: 'a' }, b_u1: { itemId: 'b' } });
    assert.equal(await recountLikes(db, 'a', { FieldValue }), 2);
    assert.deepEqual(docs.voice_like_counts.get('a'), { count: 2, updatedAt: 'now' });
    // Run again (a retried trigger): still 2, never 4.
    assert.equal(await recountLikes(db, 'a', { FieldValue }), 2);
  });

  it('deletes only the deleted item\'s likes, and its count', async () => {
    const { db, docs } = fakeDb({ a_u1: { itemId: 'a' }, a_u2: { itemId: 'a' }, b_u1: { itemId: 'b' } });
    docs.voice_like_counts.set('a', { count: 2 });
    assert.equal(await deleteLikesOf(db, 'a'), 2);
    assert.deepEqual([...docs.voice_likes.keys()], ['b_u1']);
    assert.equal(docs.voice_like_counts.has('a'), false);
  });
});
