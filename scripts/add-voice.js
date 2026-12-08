/**
 * Add a batch of WIOF Voice posts and petitions
 * =============================================
 * Reads a batch file (scripts/data/voice-<date>.json), uploads each item's image
 * (if any) to Storage (voice-images/) and writes the item, published, to
 * voice_items. The same shape and checks as the admin Voice page
 * (src/app/models/VoiceItem.ts and firestore.rules), so the team can edit the
 * items there afterwards.
 *
 * Safe to re-run: each item has a fixed document id, so running a batch again
 * updates the same items (keeping their first publish time) instead of adding copies.
 *
 * Usage (dry run by default; nothing is written without --apply):
 *   node scripts/add-voice.js --project staging scripts/data/voice-2026-12-08.json
 *   node scripts/add-voice.js --project staging scripts/data/voice-2026-12-08.json --apply
 *   node scripts/add-voice.js --project prod    scripts/data/voice-2026-12-08.json --apply
 *
 * Each item: id, type (post|petition), element, title, summary, body, and
 * optionally image (a file), video (any https link or a YouTube ID), sourceName,
 * sourceUrl. Petitions also need organiser and actionUrl (link petitions only),
 * and may have closesOn (YYYY-MM-DD). verifiedBy is the record of the fact checks;
 * it stays in the repo and is not written to Firestore.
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
const ELEMENTS = ['', 'air', 'water', 'earth', 'energy', 'spirit'];
// Same as firestore.rules (isVoiceLink) and the video check added in 9.4.0.
const WEB_LINK = /^https?:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]+)?([/?#][^\s]*)?$/;
const VIDEO = /^(|[A-Za-z0-9_-]{11}|https:\/\/[^ ]+)$/;

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectArg = args[args.indexOf('--project') + 1];
const file = args.find((a) => a.endsWith('.json'));
const project = PROJECTS[projectArg];
if (!project || !file || args.indexOf('--project') === -1) {
  console.error('Usage: node scripts/add-voice.js --project staging|prod <batch.json> [--apply]');
  process.exit(1);
}

const root = path.join(__dirname, '..');
const batch = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));

// Check the whole batch before touching anything.
const problems = [];
for (const s of batch.items) {
  const p = (m) => problems.push(`${s.id}: ${m}`);
  if (!/^voice-\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(s.id || '')) p('id must look like voice-YYYY-MM-DD-some-words');
  if (!['post', 'petition'].includes(s.type)) p('type must be post or petition');
  if (!ELEMENTS.includes(s.element || '')) p(`element must be one of ${ELEMENTS.join(', ')}`);
  if (!s.title || s.title.length > 120) p('title missing or over 120 characters');
  if (!s.summary || s.summary.length > 280) p('summary missing or over 280 characters');
  if ((s.body || '').length > 2000) p('body over 2,000 characters');
  if (s.image && !fs.existsSync(path.join(root, s.image))) p(`image not found: ${s.image}`);
  if (s.video && !VIDEO.test(s.video)) p('video must be an https link or a YouTube video ID');
  if (s.sourceUrl && !WEB_LINK.test(s.sourceUrl)) p('sourceUrl must be a full https link');
  if ((s.sourceName || '').length > 80) p('sourceName over 80 characters');
  if (!Array.isArray(s.verifiedBy) || !s.verifiedBy.length) p('needs verifiedBy: what the facts were checked against');
  if (s.type === 'petition') {
    if (!s.organiser || s.organiser.length > 80) p('a petition needs organiser (up to 80 characters)');
    if (!WEB_LINK.test(s.actionUrl || '')) p('a petition needs actionUrl, the https link where people sign');
    if (s.closesOn && !/^\d{4}-\d{2}-\d{2}$/.test(s.closesOn)) p('closesOn must be YYYY-MM-DD');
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
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${project.id}: ${batch.items.length} items from ${path.basename(file)}`);
  // The list is newest first by publishedAt: the batch's first item is shown first.
  const now = Date.now();
  for (const [i, s] of batch.items.entries()) {
    const ref = db.collection('voice_items').doc(s.id);
    const old = await ref.get();
    const media = [s.image && 'photo', s.video && 'video'].filter(Boolean).join(' + ') || 'no media';
    console.log(`  ${old.exists ? 'update' : 'add   '} ${s.type.padEnd(8)} [${s.element || '-'}] ${s.title} (${media})`);
    if (!apply) continue;

    let imageName = '';
    let imageUrl = '';
    if (s.image) {
      imageName = `${s.id}${path.extname(s.image)}`;
      const token = crypto.randomUUID();
      await bucket.upload(path.join(root, s.image), {
        destination: `voice-images/${imageName}`,
        metadata: {
          contentType: s.image.endsWith('.webp') ? 'image/webp' : undefined,
          cacheControl: 'public, max-age=86400',
          metadata: { firebaseStorageDownloadTokens: token }
        }
      });
      // The same form getDownloadURL returns, which firestore.rules expect.
      imageUrl = `https://firebasestorage.googleapis.com/v0/b/${project.bucket}/o/${encodeURIComponent('voice-images/' + imageName)}?alt=media&token=${token}`;
    }
    const petition = s.type === 'petition';
    await ref.set({
      type: s.type,
      title: s.title.trim(),
      summary: s.summary.trim(),
      body: (s.body || '').trim(),
      element: s.element || '',
      imageName,
      imageUrl,
      videoLink: (s.video || '').trim(),
      sourceName: (s.sourceName || '').trim(),
      sourceUrl: (s.sourceUrl || '').trim(),
      organiser: petition ? s.organiser.trim() : '',
      actionKind: petition ? 'link' : '',
      actionUrl: petition ? s.actionUrl.trim() : '',
      emailTo: '',
      emailSubject: '',
      emailBody: '',
      closesOn: petition ? s.closesOn || '' : '',
      published: true,
      publishedAt: old.exists && old.data().publishedAt ? old.data().publishedAt : admin.firestore.Timestamp.fromMillis(now - i * 60000),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedBy: 'scripts/add-voice.js'
    });
  }
  console.log(apply ? 'Done.' : 'Dry run only: add --apply to write.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
