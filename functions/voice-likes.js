/**
 * WIOF Voice likes (9.1.0): one voice_likes/{itemId}_{uid} doc per member
 * and post, written by the member (firestore.rules). The public count lives
 * in voice_like_counts/{itemId}, written only here.
 *
 * The count is recounted from the likes on every change, not incremented, so
 * a retried trigger or two likes at once can never leave it wrong.
 */

const ITEM_ID = /^[A-Za-z0-9_-]{1,128}$/;

/** The item a like belongs to, from the doc before or after the change. */
function likedItemId(before, after) {
  const id = String((after && after.itemId) || (before && before.itemId) || '');
  return ITEM_ID.test(id) ? id : null;
}

/** Recounts an item's likes and saves the count. Resolves to the count. */
async function recountLikes(db, itemId, { FieldValue }) {
  const snap = await db.collection('voice_likes').where('itemId', '==', itemId).count().get();
  const count = snap.data().count;
  await db.collection('voice_like_counts').doc(itemId).set({ count, updatedAt: FieldValue.serverTimestamp() });
  return count;
}

/** When an item is deleted: its likes and its count go too. Resolves to the number of likes deleted. */
async function deleteLikesOf(db, itemId) {
  let deleted = 0;
  for (;;) {
    const snap = await db.collection('voice_likes').where('itemId', '==', itemId).limit(400).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    deleted += snap.size;
  }
  await db.collection('voice_like_counts').doc(itemId).delete();
  return deleted;
}

module.exports = { likedItemId, recountLikes, deleteLikesOf };
