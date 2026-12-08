/**
 * Restore Breaking News from a remove-old-news.js backup
 * =====================================================
 *   node scripts/restore-news.js --project staging scripts/backups/news-archive-staging-<time>
 *   node scripts/restore-news.js --project staging scripts/backups/news-archive-staging-<time> --apply
 *
 * Dry run by default. Puts each story back under its original id, and its image back
 * in news-images/ with a fresh download token. Stories that already exist are skipped.
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = {
  staging: { key: 'service-account.json', bucket: 'wiof-staging.appspot.com' },
  prod: { key: 'service-account.prod.json', bucket: 'wiof-production.appspot.com' }
};
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectName = args[args.indexOf('--project') + 1];
const project = PROJECTS[projectName];
const dir = args.find((a) => a.includes('news-archive-'));
if (!project || !dir || args.indexOf('--project') === -1) {
  console.error('Usage: node scripts/restore-news.js --project staging|prod <backup folder> [--apply]');
  process.exit(1);
}
const backup = JSON.parse(fs.readFileSync(path.join(dir, 'news.json'), 'utf8'));
if (backup.project !== projectName) {
  console.error(`This backup is from ${backup.project}, not ${projectName}. Nothing restored.`);
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, project.key))), storageBucket: project.bucket });
const db = admin.firestore();
const bucket = admin.storage().bucket();

(async () => {
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}: ${backup.items.length} stories in the backup`);
  for (const a of backup.items) {
    const ref = db.collection('News').doc(a.id);
    if ((await ref.get()).exists) {
      console.log(`  skip (exists) ${a.data.headline}`);
      continue;
    }
    console.log(`  restore ${a.data.headline}`);
    if (!apply) continue;
    if (a.imageSaved) {
      await bucket.upload(path.join(dir, 'images', a.imageSaved), {
        destination: `news-images/${a.imageSaved}`,
        metadata: { metadata: { firebaseStorageDownloadTokens: crypto.randomUUID() } }
      });
    }
    await ref.set(a.data);
  }
  console.log(apply ? 'Done.' : 'Dry run only: add --apply to restore.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
