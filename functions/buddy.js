/**
 * WIOF Buddy (docs/SPECIES_PROPOSAL.md): every signed-in member is given an
 * animal or bird of their own to take care of. No two members hold the same
 * species at the same time.
 *
 * Data:
 *   buddy_species/{slug}   public facts and photos; `claimed` says only
 *                          whether it is taken, never by whom
 *   buddy_claims/{slug}    { uid, claimedAt }: admin-only. The doc id is the
 *                          species, so a species can be claimed only once
 *   users/{uid}.buddy      { slug, element, assignedAt }: written only here (the
 *                          profile rules don't let members write it)
 *
 * Uniqueness comes from the transaction: it reads the claim doc and the
 * member's profile, and creates the claim only if neither is taken. Two
 * members picking the same species at once make one transaction retry, and
 * the retry sees the claim and moves on to the next candidate.
 */

const SLUG = /^[a-z0-9-]{1,60}$/;
const CANDIDATES = 6;
const ATTEMPTS = 4;

class PoolEmptyError extends Error {
  constructor() {
    super('No unclaimed buddy species are left');
    this.name = 'PoolEmptyError';
  }
}

/**
 * Up to `limit` unclaimed, active species in a random order: those with
 * `rand` at or after a random point, wrapping round to the start.
 */
async function candidates(db, point, limit = CANDIDATES) {
  const base = db.collection('buddy_species').where('isActive', '==', true).where('claimed', '==', false);
  const after = await base.where('rand', '>=', point).orderBy('rand').limit(limit).get();
  const docs = after.docs.slice();
  if (docs.length < limit) {
    const before = await base.where('rand', '<', point).orderBy('rand').limit(limit - docs.length).get();
    docs.push(...before.docs);
  }
  return docs.map((d) => d.id);
}

/**
 * Gives the member a buddy, or returns the one they have.
 * Resolves to { slug, isNew }. Rejects with PoolEmptyError when none are left.
 */
async function assignBuddy(db, uid, { FieldValue, random = Math.random } = {}) {
  const userRef = db.collection('users').doc(uid);
  const existing = await userRef.get();
  if (!existing.exists) throw new Error('profile-missing');
  const current = existing.data().buddy;
  if (current && SLUG.test(current.slug || '')) return { slug: current.slug, isNew: false };

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const slugs = await candidates(db, random());
    if (!slugs.length) throw new PoolEmptyError();
    for (const slug of slugs) {
      const result = await db.runTransaction(async (t) => {
        const speciesRef = db.collection('buddy_species').doc(slug);
        const claimRef = db.collection('buddy_claims').doc(slug);
        const [user, species, claim] = await Promise.all([t.get(userRef), t.get(speciesRef), t.get(claimRef)]);
        const had = user.exists && user.data().buddy;
        if (had && SLUG.test(had.slug || '')) return { slug: had.slug, isNew: false };
        if (claim.exists || !species.exists) return null;
        const s = species.data();
        if (s.claimed === true || s.isActive !== true) return null;
        t.create(claimRef, { uid, slug, claimedAt: FieldValue.serverTimestamp() });
        t.update(speciesRef, { claimed: true });
        // The element goes on the profile too, for the Buddy Keeper stamp (passport.js).
        t.update(userRef, { buddy: { slug, element: s.element || null, assignedAt: FieldValue.serverTimestamp() } });
        return { slug, isNew: true };
      });
      if (result) return result;
    }
  }
  throw new PoolEmptyError();
}

/**
 * Frees the species a member held (account deleted). Idempotent: resolves to
 * the number of species freed (0 if they had none).
 */
async function releaseBuddy(db, uid) {
  const claims = await db.collection('buddy_claims').where('uid', '==', uid).get();
  let freed = 0;
  for (const doc of claims.docs) {
    const slug = doc.id;
    const done = await db.runTransaction(async (t) => {
      const claimRef = db.collection('buddy_claims').doc(slug);
      const speciesRef = db.collection('buddy_species').doc(slug);
      const [claim, species] = await Promise.all([t.get(claimRef), t.get(speciesRef)]);
      if (!claim.exists || claim.data().uid !== uid) return false;
      t.delete(claimRef);
      if (species.exists) t.update(speciesRef, { claimed: false });
      return true;
    });
    if (done) freed++;
  }
  return freed;
}

/**
 * Whether a species' page is shown: switching one off only stops it going to
 * new members. Whoever already has it keeps it (the website does the same:
 * isShown in src/app/models/Buddy.ts).
 */
function buddyShown(species) {
  return species.isActive === true || species.claimed === true;
}

/**
 * The link-preview fields for /buddy/:slug. Says nothing about who holds it.
 */
function buddyMeta(species, fallbackImage) {
  const name = String(species.commonName || '').trim();
  const image = String((species.photo && species.photo.og) || '');
  return {
    title: `${name}, a WIOF Buddy`,
    description: `Every WIOF member is given an animal or bird of their own to take care of, and no one else on WIOF has it. This one is the ${name}. Meet yours at World Is One Family.`,
    author: 'WIOF',
    imageUrl: /^https:\/\/firebasestorage\.googleapis\.com\//.test(image) ? image : fallbackImage,
    type: 'article'
  };
}

module.exports = { assignBuddy, releaseBuddy, buddyMeta, buddyShown, candidates, PoolEmptyError, SLUG };
