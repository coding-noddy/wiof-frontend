/**
 * Unit tests for buddy-stories.js. No emulator needed:
 *   npm run test:functions
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { cleanAnswers, firstNameOf, saveStory, reviewStory, deleteStoriesOf, hashUid, StoryError } = require('./buddy-stories');

const FieldValue = { serverTimestamp: () => 'now' };

function fakeDb(seed) {
  const data = {};
  for (const [name, docs] of Object.entries(seed)) data[name] = new Map(Object.entries(docs).map(([id, d]) => [id, { ...d }]));
  const col = (name) => data[name] || (data[name] = new Map());
  const ref = (name, id) => ({
    get: async () => {
      const d = col(name).get(id);
      return { id, exists: d !== undefined, data: () => (d === undefined ? undefined : { ...d }) };
    },
    set: async (d, opts) => col(name).set(id, opts && opts.merge ? { ...(col(name).get(id) || {}), ...d } : { ...d }),
    update: async (d) => {
      if (!col(name).has(id)) throw new Error('no doc');
      col(name).set(id, { ...col(name).get(id), ...d });
    },
    delete: async () => col(name).delete(id)
  });
  return { data, collection: (name) => ({ doc: (id) => ref(name, id) }) };
}

const full = (extra = {}) => ({
  home: { text: 'It lives in the high mountains of the South Island of New Zealand.', source: 'https://en.wikipedia.org/wiki/Kea' },
  food: { text: 'It eats roots, leaves, berries, insects and sometimes carrion.', source: 'https://www.doc.govt.nz/kea' },
  threat: { text: 'Introduced predators such as stoats eat its eggs and chicks.', source: 'https://www.keaconservation.co.nz/' },
  help: { text: 'Never feed kea, and support predator control in their mountains.', source: 'https://www.doc.govt.nz/kea-help' },
  ...extra
});

const seed = () => ({
  users: { u1: { firstName: 'Asha', displayName: 'Asha Rao', buddy: { slug: 'kea', element: 'air' } }, u2: { displayName: 'Ben' } },
  buddy_species: { kea: { commonName: 'Kea', element: 'air' } },
  admins: { a1: {} }
});

describe('cleanAnswers', () => {
  it('allows an unfinished draft but checks lengths and links', () => {
    const a = cleanAnswers({ home: { text: '  Mountains  ', source: '' } }, { complete: false });
    assert.equal(a.home.text, 'Mountains');
    assert.equal(a.food.text, '');
    assert.throws(() => cleanAnswers({ home: { text: 'x'.repeat(601) } }, { complete: false }), StoryError);
    assert.throws(() => cleanAnswers({ home: { text: 'ok', source: 'javascript:alert(1)' } }, { complete: false }), /full web link/);
    assert.throws(() => cleanAnswers({ home: { text: 'ok', source: 'www.example.com' } }, { complete: false }), /full web link/);
  });

  it('needs every answer and every link to send', () => {
    assert.doesNotThrow(() => cleanAnswers(full(), { complete: true }));
    assert.throws(() => cleanAnswers(full({ food: { text: 'Too short', source: 'https://a.org' } }), { complete: true }), /at least 30/);
    assert.throws(() => cleanAnswers(full({ food: { text: 'It eats roots, leaves, berries and insects too.', source: '' } }), { complete: true }), /link/);
  });
});

describe('firstNameOf', () => {
  it('uses the first name, or the first word of the display name', () => {
    assert.equal(firstNameOf({ firstName: 'Asha', displayName: 'Asha Rao' }), 'Asha');
    assert.equal(firstNameOf({ displayName: 'Ben Smith' }), 'Ben');
    assert.equal(firstNameOf({}), null);
  });
});

describe('saveStory', () => {
  it('saves a draft, then sends it to WIOF', async () => {
    const db = fakeDb(seed());
    assert.deepEqual(await saveStory(db, 'u1', { answers: { home: { text: 'Mountains', source: '' } } }, { FieldValue }), { status: 'draft' });
    assert.equal(db.data.buddy_stories.get('u1').slug, 'kea');
    assert.deepEqual(await saveStory(db, 'u1', { answers: full(), adult: true, submit: true }, { FieldValue }), { status: 'submitted' });
    const s = db.data.buddy_stories.get('u1');
    assert.equal(s.status, 'submitted');
    assert.equal(s.adult, true);
    assert.equal(s.submittedAt, 'now');
  });

  it('needs a buddy, and is locked while WIOF reviews it', async () => {
    const db = fakeDb(seed());
    await assert.rejects(saveStory(db, 'u2', { answers: full() }, { FieldValue }), /Meet your WIOF Buddy/);
    await saveStory(db, 'u1', { answers: full(), submit: true }, { FieldValue });
    await assert.rejects(saveStory(db, 'u1', { answers: full() }, { FieldValue }), /with WIOF for review/);
  });

  it('only takes adult: true as 18 or older', async () => {
    const db = fakeDb(seed());
    await saveStory(db, 'u1', { answers: full(), adult: 'yes', submit: true }, { FieldValue });
    assert.equal(db.data.buddy_stories.get('u1').adult, false);
  });
});

describe('reviewStory', () => {
  it('publishes a copy with no uid, the first name only for adults, and marks the stamp', async () => {
    const db = fakeDb(seed());
    await saveStory(db, 'u1', { answers: full(), adult: true, submit: true }, { FieldValue });
    assert.deepEqual(await reviewStory(db, 'a1', { uid: 'u1', action: 'publish' }, { FieldValue }), { status: 'published' });
    const pub = db.data.buddy_story_public.get('kea');
    assert.equal(pub.byline, 'Asha');
    assert.equal(pub.commonName, 'Kea');
    assert.equal(pub.element, 'air');
    assert.equal(pub.uidHash, hashUid('u1'));
    assert.ok(!JSON.stringify(pub).includes('u1'));
    assert.equal(db.data.buddy_stories.get('u1').status, 'published');
    assert.equal(db.data.users.get('u1')['buddyStory.publishedAt'], 'now');
  });

  it('shows "a WIOF member" for anyone who did not say they are 18 or older', async () => {
    const db = fakeDb(seed());
    await saveStory(db, 'u1', { answers: full(), submit: true }, { FieldValue });
    await reviewStory(db, 'a1', { uid: 'u1', action: 'publish' }, { FieldValue });
    assert.equal(db.data.buddy_story_public.get('kea').byline, null);
  });

  it('sends a story back only with a note, and only publishes one sent to WIOF', async () => {
    const db = fakeDb(seed());
    await saveStory(db, 'u1', { answers: full() }, { FieldValue });
    await assert.rejects(reviewStory(db, 'a1', { uid: 'u1', action: 'publish' }, { FieldValue }), /Only a story sent/);
    await saveStory(db, 'u1', { answers: full(), submit: true }, { FieldValue });
    await assert.rejects(reviewStory(db, 'a1', { uid: 'u1', action: 'return' }, { FieldValue }), /note/);
    assert.deepEqual(await reviewStory(db, 'a1', { uid: 'u1', action: 'return', note: 'Please add where you read about its food.' }, { FieldValue }), { status: 'returned' });
    assert.equal(db.data.buddy_stories.get('u1').note, 'Please add where you read about its food.');
    // The member can change it again.
    assert.deepEqual(await saveStory(db, 'u1', { answers: full() }, { FieldValue }), { status: 'draft' });
  });

  it('takes a published story down', async () => {
    const db = fakeDb(seed());
    await saveStory(db, 'u1', { answers: full(), submit: true }, { FieldValue });
    await reviewStory(db, 'a1', { uid: 'u1', action: 'publish' }, { FieldValue });
    await reviewStory(db, 'a1', { uid: 'u1', action: 'unpublish', note: 'One source no longer works.' }, { FieldValue });
    assert.equal(db.data.buddy_story_public.has('kea'), false);
    assert.equal(db.data.buddy_stories.get('u1').status, 'returned');
  });

  it("won't publish for a member who no longer has that buddy", async () => {
    const db = fakeDb(seed());
    await saveStory(db, 'u1', { answers: full(), submit: true }, { FieldValue });
    db.data.users.get('u1').buddy = { slug: 'other' };
    await assert.rejects(reviewStory(db, 'a1', { uid: 'u1', action: 'publish' }, { FieldValue }), /no longer has/);
  });
});

describe('deleteStoriesOf', () => {
  it("removes the member's story and their public copy, never someone else's", async () => {
    const db = fakeDb(seed());
    await saveStory(db, 'u1', { answers: full(), submit: true }, { FieldValue });
    await reviewStory(db, 'a1', { uid: 'u1', action: 'publish' }, { FieldValue });
    assert.equal(await deleteStoriesOf(db, 'u1'), true);
    assert.equal(db.data.buddy_stories.has('u1'), false);
    assert.equal(db.data.buddy_story_public.has('kea'), false);

    const db2 = fakeDb({ ...seed(), buddy_stories: { u9: { slug: 'kea' } }, buddy_story_public: { kea: { uidHash: hashUid('someone-else') } } });
    await deleteStoriesOf(db2, 'u9');
    assert.equal(db2.data.buddy_story_public.has('kea'), true);
    assert.equal(await deleteStoriesOf(db2, 'nobody'), false);
  });
});
