/**
 * Add (or update) Environment Calendar occasions from a batch file
 * ================================================================
 * Reads scripts/data/occasions-<date>.json and, for each occasion:
 *  - uploads its image to environment-calendar/<file name> with a download token;
 *  - writes Envcal/<id> with the fields Admin → Calendar saves. A fact with a
 *    source is saved as 'reviewed', so Today on WIOF shows it with its source.
 *
 * Occasions are annual: month is 0-11 (0 = January) and day is "1"-"31".
 * Re-running updates the same occasions. Dry run by default; nothing is written
 * without --apply.
 *   node scripts/add-occasion.js --project staging scripts/data/occasions-2026-12-08.json
 *   node scripts/add-occasion.js --project staging scripts/data/occasions-2026-12-08.json --apply
 *
 * Each occasion: id, month, day, occasion, description, showMoreLink, fact, factSource,
 * image (path), imageCredit and verifiedBy (both kept in the file, not written).
 * The calendar shows no photo credits, so use public-domain or CC0 images.
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = {
  staging: { key: 'service-account.json', bucket: 'wiof-staging.appspot.com' },
  prod: { key: 'service-account.prod.json', bucket: 'wiof-production.appspot.com' }
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectName = args[args.indexOf('--project') + 1];
const project = PROJECTS[projectName];
const file = args.find((a, i) => a.endsWith('.json') && args[i - 1] !== '--project');
if (!project || args.indexOf('--project') === -1 || !file) {
  console.error('Usage: node scripts/add-occasion.js --project staging|prod <occasions.json> [--apply]');
  process.exit(1);
}
const root = path.join(__dirname, '..');
const { occasions } = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));

const problems = [];
for (const o of occasions || []) {
  const p = (m) => problems.push(`${o.id || '?'}: ${m}`);
  if (!/^occasion-[a-z0-9-]{3,80}$/.test(o.id || '')) p('id must look like occasion-<words>');
  if (!Number.isInteger(o.month) || o.month < 0 || o.month > 11) p('month must be 0-11 (0 = January)');
  const days = new Date(2024, o.month + 1, 0).getDate();
  if (!/^\d{1,2}$/.test(o.day || '') || +o.day < 1 || +o.day > days) p(`day must be "1"-"${days}"`);
  if (!o.occasion || !o.description) p('occasion and description are required');
  if (!/^https:\/\//.test(o.showMoreLink || '')) p('showMoreLink must be an https link');
  if (!o.fact || o.fact.length > 300) p('fact is required (at most 300 characters)');
  if (!/^https:\/\//.test(o.factSource || '')) p('factSource must be an https link');
  if (!o.image || !fs.existsSync(path.join(root, o.image))) p(`missing image file ${o.image}`);
  if (!o.imageCredit) p('imageCredit is required');
  if (!Array.isArray(o.verifiedBy) || o.verifiedBy.length < 1) p('verifiedBy must list the sources checked');
}
if (!occasions?.length) problems.push('no occasions in the file');
if (problems.length) {
  console.error('Not valid:\n  ' + problems.join('\n  '));
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, project.key))), storageBucket: project.bucket });
const db = admin.firestore();
const bucket = admin.storage().bucket();

async function upload(localPath, objectPath) {
  const f = bucket.file(objectPath);
  const [exists] = await f.exists();
  let token = exists ? String((await f.getMetadata())[0].metadata?.firebaseStorageDownloadTokens || '').split(',')[0] : '';
  if (!token) token = crypto.randomUUID();
  await bucket.upload(path.join(root, localPath), {
    destination: objectPath,
    metadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000', metadata: { firebaseStorageDownloadTokens: token } }
  });
}

(async () => {
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}: ${occasions.length} occasions from ${path.basename(file)}`);
  const all = await db.collection('Envcal').get();
  for (const o of occasions) {
    const old = await db.collection('Envcal').doc(o.id).get();
    const sameDay = all.docs.filter((d) => d.id !== o.id && +d.data().month === o.month && String(d.data().day) === o.day).map((d) => d.data().occasion);
    const dup = all.docs.find((d) => d.id !== o.id && String(d.data().occasion || '').trim().toLowerCase() === o.occasion.trim().toLowerCase());
    if (dup) { console.error(`  "${o.occasion}" already exists as ${dup.id}; not adding a duplicate`); process.exit(1); }
    console.log(`  ${old.exists ? 'update' : 'add   '} ${o.day} ${MONTHS[o.month]}: ${o.occasion}${sameDay.length ? ` (same day as: ${sameDay.join(', ')})` : ''}`);
    if (!apply) continue;
    const imageName = path.basename(o.image);
    await upload(o.image, `environment-calendar/${imageName}`);
    await db.collection('Envcal').doc(o.id).set({
      id: o.id,
      month: o.month,
      day: o.day,
      occasion: o.occasion,
      imageName,
      description: o.description,
      showMoreLink: o.showMoreLink,
      fact: o.fact,
      factSource: o.factSource,
      factStatus: 'reviewed',
      relatedContent: old.exists ? old.data().relatedContent || [] : [],
      relatedKeys: old.exists ? old.data().relatedKeys || [] : [],
      updatedBy: 'scripts/add-occasion.js'
    });
  }
  console.log(apply ? 'Done.' : 'Dry run only: add --apply to write.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
