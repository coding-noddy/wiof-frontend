/**
 * Remove old WIOF Voice items (keeping one or more batches)
 * =========================================================
 * Deletes every item in voice_items that is NOT in the given batch file(s), with
 * its image in Storage (voice-images/), its like count (voice_like_counts) and its
 * likes (voice_likes). Before deleting, it saves a full backup of all of those in
 * scripts/backups/voice-archive-<project>-<time>/ (git-ignored).
 *
 * Dry run by default; nothing is deleted without --apply.
 *   node scripts/remove-old-voice.js --project staging --keep scripts/data/voice-2026-12-08.json
 *   node scripts/remove-old-voice.js --project staging --keep scripts/data/voice-2026-12-08.json --apply
 *
 * Refuses to run if none of the kept items are in voice_items yet (so it can never
 * empty Voice): add the new batch first (add-voice.js), then remove.
 */
const path = require('path');
const fs = require('fs');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = {
  staging: { key: 'service-account.json', bucket: 'wiof-staging.appspot.com' },
  prod: { key: 'service-account.prod.json', bucket: 'wiof-production.appspot.com' }
};
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectName = args[args.indexOf('--project') + 1];
const project = PROJECTS[projectName];
const keepFiles = args.filter((a, i) => args[i - 1] === '--keep');
if (!project || args.indexOf('--project') === -1 || !keepFiles.length) {
  console.error('Usage: node scripts/remove-old-voice.js --project staging|prod --keep <batch.json> [--keep <batch.json>] [--apply]');
  process.exit(1);
}
const keep = new Set(keepFiles.flatMap((f) => JSON.parse(fs.readFileSync(path.resolve(f), 'utf8')).items.map((s) => s.id)));

admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, project.key))), storageBucket: project.bucket });
const db = admin.firestore();
const bucket = admin.storage().bucket();

(async () => {
  const snap = await db.collection('voice_items').get();
  const kept = snap.docs.filter((d) => keep.has(d.id));
  const old = snap.docs.filter((d) => !keep.has(d.id));
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}: ${snap.size} items, keeping ${kept.length}, removing ${old.length}`);
  if (!kept.length) {
    console.error('None of the items to keep are in voice_items yet: add the new batch first (add-voice.js). Nothing removed.');
    process.exit(1);
  }
  for (const d of old) {
    const x = d.data();
    console.log(`  remove ${(x.type || '?').padEnd(8)} ${x.published ? 'published' : 'draft    '} ${x.title}`);
  }
  if (!apply) {
    console.log('Dry run only: add --apply to back up and remove.');
    return;
  }

  // 1. Back up everything first.
  const dir = path.join(__dirname, 'backups', `voice-archive-${projectName}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  fs.mkdirSync(path.join(dir, 'images'), { recursive: true });
  const keptImages = new Set(kept.map((d) => d.data().imageName).filter(Boolean));
  const archive = [];
  for (const d of old) {
    const x = d.data();
    let imageSaved = null;
    if (x.imageName) {
      const file = bucket.file(`voice-images/${x.imageName}`);
      const [exists] = await file.exists();
      if (exists) {
        await file.download({ destination: path.join(dir, 'images', x.imageName) });
        imageSaved = x.imageName;
      }
    }
    const count = await db.collection('voice_like_counts').doc(d.id).get();
    const likes = await db.collection('voice_likes').where('itemId', '==', d.id).get();
    archive.push({
      id: d.id,
      data: x,
      imageSaved,
      likeCount: count.exists ? count.data() : null,
      likes: likes.docs.map((l) => ({ id: l.id, data: l.data() }))
    });
  }
  fs.writeFileSync(path.join(dir, 'voice.json'), JSON.stringify({ project: projectName, removedAt: new Date().toISOString(), items: archive }, null, 2));
  console.log(`Backed up ${archive.length} items, ${archive.filter((a) => a.imageSaved).length} images and ${archive.reduce((n, a) => n + a.likes.length, 0)} likes to ${dir}`);

  // 2. Remove: likes, like count, the item, then its image (unless a kept item uses it).
  for (const a of archive) {
    for (const l of a.likes) await db.collection('voice_likes').doc(l.id).delete();
    if (a.likeCount) await db.collection('voice_like_counts').doc(a.id).delete();
    await db.collection('voice_items').doc(a.id).delete();
    if (a.imageSaved && !keptImages.has(a.imageSaved)) {
      await bucket.file(`voice-images/${a.imageSaved}`).delete().catch((e) => console.warn(`  image ${a.imageSaved}: ${e.message}`));
    }
  }
  console.log(`Removed ${archive.length} old items. Voice now has ${kept.length}.`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
