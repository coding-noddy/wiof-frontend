/**
 * Add a batch of Breaking News stories
 * ====================================
 * Reads a batch file (scripts/data/news-<date>.json), uploads each story's image to
 * Storage (news-images/) and writes the story to the News collection.
 *
 * Safe to re-run: each story has a fixed document id, so running a batch twice
 * updates the same stories instead of adding copies.
 *
 * Usage (dry run by default; nothing is written without --apply):
 *   node scripts/add-news.js --project staging scripts/data/news-2026-12-08.json
 *   node scripts/add-news.js --project staging scripts/data/news-2026-12-08.json --apply
 *   node scripts/add-news.js --project prod    scripts/data/news-2026-12-08.json --apply
 *
 * Media (9.4.0): each story has an "image" (a file), a "video" (any link: YouTube,
 * Vimeo, a video file, or a page such as Instagram or a news site), or both. With
 * both, the photo shows with a play button; with only a video, the video shows.
 *
 * Keys: scripts/service-account.json (staging), scripts/service-account.prod.json (prod).
 * The batch file's verifiedBy lists are kept in the repo as the record of the checks;
 * they are not written to Firestore.
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
// firebase-admin from functions/: the scripts/ copy can't load Auth on Node 20 (see docs/PRODUCTION_LAUNCH_RUNBOOK.md).
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = {
  staging: { key: 'service-account.json', bucket: 'wiof-staging.appspot.com', id: 'wiof-staging' },
  prod: { key: 'service-account.prod.json', bucket: 'wiof-production.appspot.com', id: 'wiof-production' }
};
const CATEGORIES = ['Air', 'Water', 'Earth', 'Energy', 'Spirit'];

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectArg = args[args.indexOf('--project') + 1];
const file = args.find((a) => a.endsWith('.json'));
const project = PROJECTS[projectArg];
if (!project || !file || args.indexOf('--project') === -1) {
  console.error('Usage: node scripts/add-news.js --project staging|prod <batch.json> [--apply]');
  process.exit(1);
}

const root = path.join(__dirname, '..');
const batch = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));

// Check the whole batch before touching anything.
const problems = [];
for (const s of batch.items) {
  if (!/^news-\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(s.id || '')) problems.push(`${s.id}: id must look like news-YYYY-MM-DD-some-words`);
  if (!CATEGORIES.includes(s.category)) problems.push(`${s.id}: category must be one of ${CATEGORIES.join(', ')}`);
  if (!s.headline || s.headline.length > 90) problems.push(`${s.id}: headline missing or over 90 characters`);
  if (!/^https:\/\//.test(s.newsSource || '')) problems.push(`${s.id}: newsSource must be an https link`);
  if (!Array.isArray(s.verifiedBy) || !s.verifiedBy.length) problems.push(`${s.id}: needs at least one other source in verifiedBy`);
  if (isNaN(Date.parse(s.date))) problems.push(`${s.id}: bad date`);
  if (!s.image && !s.video) problems.push(`${s.id}: needs an image, a video link, or both`);
  if (s.image && !fs.existsSync(path.join(root, s.image))) problems.push(`${s.id}: image not found: ${s.image}`);
  if (s.video && !/^[A-Za-z0-9_-]{11}$/.test(s.video) && !/^https:\/\/\S+$/.test(s.video)) {
    problems.push(`${s.id}: video must be an https link or a YouTube video ID`);
  }
  if (/<script|on\w+=/i.test(s.content || '')) problems.push(`${s.id}: content must not contain scripts or event handlers`);
  // A photo that isn't WIOF's own must say whose it is and under what licence.
  const ownImage = !s.image || s.image.startsWith('src/assets/');
  const c = s.imageCredit;
  if (!ownImage && !(c && c.author && /^https:\/\//.test(c.source || '') && c.license)) {
    problems.push(`${s.id}: a photo from elsewhere needs imageCredit { author, source (https), license }`);
  }
  if (!ownImage && c && !/(Public domain|CC0|CC BY( |-SA |$)|CC BY \d|CC BY-SA \d)/i.test(c.license)) {
    problems.push(`${s.id}: licence "${c && c.license}" isn't one we can use (public domain, CC0, CC BY or CC BY-SA)`);
  }
}
if (problems.length) {
  console.error('Batch has problems, nothing written:\n  ' + problems.join('\n  '));
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert(require(path.join(__dirname, project.key))),
  storageBucket: project.bucket
});
const db = admin.firestore();
const bucket = admin.storage().bucket();

(async () => {
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${project.id}: ${batch.items.length} stories from ${path.basename(file)}`);
  for (const s of batch.items) {
    const ref = db.collection('News').doc(s.id);
    const exists = (await ref.get()).exists;
    const imageName = s.image ? `${s.id}${path.extname(s.image)}` : null;
    // Noon IST on the story's day, so it shows on that date wherever it is read.
    const date = Date.parse(`${s.date}T12:00:00+05:30`);
    const media = s.image && s.video ? 'photo + video' : s.image ? 'photo' : 'video';
    console.log(`  ${exists ? 'update' : 'add   '} ${s.date} [${s.category}] ${s.headline} (${media})`);
    if (!apply) continue;
    if (s.image) await bucket.upload(path.join(root, s.image), {
      destination: `news-images/${imageName}`,
      metadata: {
        contentType: s.image.endsWith('.webp') ? 'image/webp' : undefined,
        cacheControl: 'public, max-age=86400',
        // The app reads images with getDownloadURL, which needs a download token.
        metadata: { firebaseStorageDownloadTokens: crypto.randomUUID() }
      }
    });
    await ref.set({
      newsId: s.id,
      headline: s.headline,
      content: s.content,
      category: s.category,
      date,
      mediaType: s.image ? 'image' : 'video',
      mediaLink: s.image ? imageName : s.video,
      // '' rather than leaving it out, so re-running a batch also clears an old link.
      videoLink: s.image && s.video ? s.video : '',
      newsSource: s.newsSource,
      ...(s.imageCredit ? { imageCredit: s.imageCredit } : {})
    });
  }
  console.log(apply ? 'Done.' : 'Dry run only: add --apply to write.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
