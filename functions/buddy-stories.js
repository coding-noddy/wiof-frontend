/**
 * Buddy stories (docs/SPECIES_PROPOSAL.md §4 step 7, §14)
 * ======================================================
 *
 * A member researches their WIOF Buddy: four short answers in their own
 * words, each with the link it comes from. The story is a private draft
 * (buddy_stories/{uid}) until they send it to WIOF; an admin reviews it and
 * publishes it, or sends it back with a note. Publishing copies it to
 * buddy_story_public/{slug}, which holds no uid and, as byline, only the
 * member's first name, and only when they said they are 18 or older
 * (otherwise "a WIOF member"). Both collections are written only here.
 *
 * Under-18 members: India's DPDP Rules (Rule 10, verifiable parental
 * consent) are due in force around May 2027. Until the site has a consent
 * flow, nothing that names an under-18 member is published.
 */

const QUESTIONS = ['home', 'food', 'threat', 'help'];
const MIN_TEXT = 30;
const MAX_TEXT = 600;
const MAX_URL = 2000;
const MAX_NOTE = 500;
const URL_RE = /^https?:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:\d+)?([/?#][^\s]*)?$/;

class StoryError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const clean = (v) => String(v == null ? '' : v).replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

/**
 * The answers as they will be stored, or a StoryError. A draft may be
 * unfinished; a story sent to WIOF needs every answer and every link.
 */
function cleanAnswers(raw, { complete }) {
  const answers = {};
  for (const q of QUESTIONS) {
    const a = (raw && raw[q]) || {};
    const text = clean(a.text);
    const source = clean(a.source);
    if (text.length > MAX_TEXT) throw new StoryError('invalid-argument', `Please keep each answer under ${MAX_TEXT} characters.`);
    if (source && (source.length > MAX_URL || !URL_RE.test(source))) throw new StoryError('invalid-argument', 'Each source needs to be a full web link, starting with https://');
    if (complete) {
      if (text.length < MIN_TEXT) throw new StoryError('invalid-argument', `Please write at least ${MIN_TEXT} characters for every answer.`);
      if (!source) throw new StoryError('invalid-argument', 'Please add the link you found each answer on.');
    }
    answers[q] = { text, source };
  }
  return answers;
}

/** The first name shown with a published story, or null. */
function firstNameOf(profile) {
  const p = profile || {};
  const name = clean(p.firstName) || clean(p.displayName).split(' ')[0] || '';
  return name.slice(0, 40) || null;
}

/**
 * Saves the member's story: a draft, or (submit) sends it to WIOF.
 * Resolves to { status }.
 */
async function saveStory(db, uid, input, { FieldValue }) {
  const data = input || {};
  const submit = data.submit === true;
  const answers = cleanAnswers(data.answers, { complete: submit });
  const adult = data.adult === true;
  const profile = await db.collection('users').doc(uid).get();
  const slug = profile.exists && profile.data().buddy && profile.data().buddy.slug;
  if (!slug) throw new StoryError('failed-precondition', 'Meet your WIOF Buddy first, then you can write its story.');
  const ref = db.collection('buddy_stories').doc(uid);
  const existing = await ref.get();
  const before = existing.exists ? existing.data() : null;
  if (before && before.status === 'submitted' && !submit) {
    throw new StoryError('failed-precondition', "Your story is with WIOF for review. You can change it once it's back.");
  }
  const status = submit ? 'submitted' : 'draft';
  const update = { uid, slug, answers, adult, status, updatedAt: FieldValue.serverTimestamp() };
  if (!before || before.slug !== slug) update.createdAt = FieldValue.serverTimestamp();
  if (submit) {
    update.submittedAt = FieldValue.serverTimestamp();
    update.note = '';
  }
  await ref.set(update, { merge: true });
  return { status };
}

/**
 * An admin reviews a story: publish, return (with a note) or unpublish.
 * Resolves to { status }.
 */
async function reviewStory(db, reviewerUid, input, { FieldValue }) {
  const data = input || {};
  const uid = String(data.uid || '');
  const action = data.action;
  const note = clean(data.note).slice(0, MAX_NOTE);
  if (!uid || !['publish', 'return', 'unpublish'].includes(action)) throw new StoryError('invalid-argument', 'Unknown review action.');
  const ref = db.collection('buddy_stories').doc(uid);
  const story = await ref.get();
  if (!story.exists) throw new StoryError('not-found', 'That story no longer exists.');
  const s = story.data();
  const publicRef = db.collection('buddy_story_public').doc(String(s.slug));
  const reviewed = { reviewedAt: FieldValue.serverTimestamp(), reviewedBy: reviewerUid };

  if (action === 'return' || action === 'unpublish') {
    if (!note) throw new StoryError('invalid-argument', 'Please add a note for the member: what to change.');
    if (action === 'unpublish') {
      const pub = await publicRef.get();
      if (pub.exists && pub.data().uidHash === hashUid(uid)) await publicRef.delete();
    }
    await ref.update({ status: 'returned', note, ...reviewed });
    return { status: 'returned' };
  }

  if (s.status !== 'submitted') throw new StoryError('failed-precondition', 'Only a story sent to WIOF can be published.');
  const answers = cleanAnswers(s.answers, { complete: true });
  const [profile, species] = await Promise.all([
    db.collection('users').doc(uid).get(),
    db.collection('buddy_species').doc(String(s.slug)).get()
  ]);
  const p = profile.exists ? profile.data() : {};
  if (!p.buddy || p.buddy.slug !== s.slug) throw new StoryError('failed-precondition', 'This member no longer has that buddy.');
  if (!species.exists) throw new StoryError('failed-precondition', 'That species is no longer in the catalogue.');
  const sp = species.data();
  const firstTime = !s.publishedAt;
  await publicRef.set({
    slug: s.slug,
    commonName: sp.commonName || '',
    element: sp.element || null,
    answers,
    byline: s.adult === true ? firstNameOf(p) : null,
    uidHash: hashUid(uid),
    publishedAt: firstTime ? FieldValue.serverTimestamp() : s.publishedAt,
    updatedAt: FieldValue.serverTimestamp()
  });
  await ref.update({ status: 'published', note: '', ...reviewed, ...(firstTime ? { publishedAt: FieldValue.serverTimestamp() } : {}) });
  // The Passport's Buddy Story stamp reads this (members can't write it).
  if (!(p.buddyStory && p.buddyStory.publishedAt)) {
    await db.collection('users').doc(uid).update({ 'buddyStory.publishedAt': FieldValue.serverTimestamp() });
  }
  return { status: 'published' };
}

/**
 * An account is deleted: its story goes, and so does the public copy if it
 * is theirs (the species may already have a new keeper with their own).
 */
async function deleteStoriesOf(db, uid) {
  const ref = db.collection('buddy_stories').doc(uid);
  const story = await ref.get();
  if (!story.exists) return false;
  const slug = story.data().slug;
  if (slug) {
    const publicRef = db.collection('buddy_story_public').doc(String(slug));
    const pub = await publicRef.get();
    if (pub.exists && pub.data().uidHash === hashUid(uid)) await publicRef.delete();
  }
  await ref.delete();
  return true;
}

/** Links a public story to its writer without showing the uid. */
function hashUid(uid) {
  return require('crypto').createHash('sha256').update(`buddy-story:${uid}`).digest('hex').slice(0, 24);
}

module.exports = { QUESTIONS, MIN_TEXT, MAX_TEXT, StoryError, cleanAnswers, firstNameOf, saveStory, reviewStory, deleteStoriesOf, hashUid };
