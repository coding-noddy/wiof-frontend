/**
 * Remove old Breaking News (keeping a batch)
 * ==========================================
 * Deletes every story in the News collection that is NOT in the given batch file(s),
 * with its image in Storage (news-images/). Before deleting, it saves a full backup:
 * every removed story's fields, and its image file, in
 * scripts/backups/news-archive-<project>-<time>/ (git-ignored). restore-news.js puts them back.
 *
 * Dry run by default; nothing is deleted without --apply.
 *   node scripts/remove-old-news.js --project staging --keep scripts/data/news-2026-12-08.json
 *   node scripts/remove-old-news.js --project prod    --keep scripts/data/news-2026-12-08.json --apply
 *
 * Refuses to run if none of the kept stories are in the collection yet (so it can
 * never empty Breaking News): add the new batch first (add-news.js), then remove.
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
  console.error('Usage: node scripts/remove-old-news.js --project staging|prod --keep <batch.json> [--keep <batch.json>] [--apply]');
  process.exit(1);
}
const keep = new Set(keepFiles.flatMap((f) => JSON.parse(fs.readFileSync(path.resolve(f), 'utf8')).items.map((s) => s.id)));

admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, project.key))), storageBucket: project.bucket });
const db = admin.firestore();
const bucket = admin.storage().bucket();

(async () => {
  const snap = await db.collection('News').get();
  const kept = snap.docs.filter((d) => keep.has(d.id));
  const old = snap.docs.filter((d) => !keep.has(d.id));
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}: ${snap.size} stories, keeping ${kept.length}, removing ${old.length}`);
  if (!kept.length) {
    console.error('None of the stories to keep are in News yet: add the new batch first (add-news.js). Nothing removed.');
    process.exit(1);
  }
  const keptImages = new Set(kept.map((d) => d.data().mediaLink));
  for (const d of old.sort((a, b) => (b.data().date || 0) - (a.data().date || 0))) {
    const x = d.data();
    console.log(`  remove ${x.date ? new Date(x.date).toISOString().slice(0, 10) : '????-??-??'} [${x.category || '-'}] ${x.headline}`);
  }
  if (!apply) {
    console.log('Dry run only: add --apply to back up and remove.');
    return;
  }

  // 1. Back up everything first; stop if any image can't be saved.
  const dir = path.join(__dirname, 'backups', `news-archive-${projectName}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  fs.mkdirSync(path.join(dir, 'images'), { recursive: true });
  const archive = [];
  for (const d of old) {
    const x = d.data();
    let imageSaved = null;
    if (x.mediaType === 'image' && x.mediaLink) {
      const file = bucket.file(`news-images/${x.mediaLink}`);
      const [exists] = await file.exists();
      if (exists) {
        await file.download({ destination: path.join(dir, 'images', x.mediaLink) });
        imageSaved = x.mediaLink;
      }
    }
    archive.push({ id: d.id, data: x, imageSaved });
  }
  fs.writeFileSync(path.join(dir, 'news.json'), JSON.stringify({ project: projectName, removedAt: new Date().toISOString(), items: archive }, null, 2));
  console.log(`Backed up ${archive.length} stories and ${archive.filter((a) => a.imageSaved).length} images to ${dir}`);

  // 2. Remove: the story, then its image (unless a kept story uses the same file).
  for (const a of archive) {
    await db.collection('News').doc(a.id).delete();
    if (a.imageSaved && !keptImages.has(a.imageSaved)) {
      await bucket.file(`news-images/${a.imageSaved}`).delete().catch((e) => console.warn(`  image ${a.imageSaved}: ${e.message}`));
    }
  }
  console.log(`Removed ${archive.length} old stories. Breaking News now shows ${kept.length}.`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
