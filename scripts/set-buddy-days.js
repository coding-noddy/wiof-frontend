#!/usr/bin/env node
/**
 * WIOF Buddy special days (docs/SPECIES_PROPOSAL.md §12)
 * ======================================================
 *
 * Writes each species' own special days (scripts/data/buddy-days.json, linked
 * by hand) to buddy_species/{slug}.days, and removes days from any species no
 * longer listed (it then celebrates World Wildlife Day, the default in code).
 * Only `days` changes; photos, facts and claims are untouched.
 *
 * DRY RUN BY DEFAULT. --apply writes.
 *
 * Usage:
 *   node scripts/set-buddy-days.js --project staging
 *   node scripts/set-buddy-days.js --project staging --apply
 *
 * Keys: scripts/service-account.json (staging), scripts/service-account.prod.json (prod).
 */

const path = require('path');
const { createRequire } = require('module');

const functionsRequire = createRequire(path.resolve(__dirname, '../functions/package.json'));
const { initializeApp, cert } = functionsRequire('firebase-admin/app');
const { getFirestore, FieldValue } = functionsRequire('firebase-admin/firestore');
const { buddyDayDate } = require('../functions/buddy-days');

const PROJECTS = {
  staging: { key: 'service-account.json' },
  prod: { key: 'service-account.prod.json' }
};

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectName = args.includes('--project') ? args[args.indexOf('--project') + 1] : null;
const project = PROJECTS[projectName];
if (!project) {
  console.error('Usage: node scripts/set-buddy-days.js --project staging|prod [--apply]');
  process.exit(1);
}

const data = require('./data/buddy-days.json');

/** slug -> the days stored on it (what the app shows; sources stay in the data file). */
function plan() {
  const bySlug = new Map();
  for (const d of data.days) {
    if (!buddyDayDate(d.when, new Date().getFullYear())) throw new Error(`Bad date rule for ${d.id}`);
    const stored = { id: d.id, name: d.name, when: d.when, founder: d.founder, url: d.url };
    for (const slug of d.species) bySlug.set(slug, [...(bySlug.get(slug) || []), stored]);
  }
  return bySlug;
}

(async () => {
  initializeApp({ credential: cert(require(path.join(__dirname, project.key))) });
  const db = getFirestore();
  const wanted = plan();
  const snap = await db.collection('buddy_species').get();
  const existing = new Map(snap.docs.map((d) => [d.id, d]));

  const missing = [...wanted.keys()].filter((slug) => !existing.has(slug));
  const writes = [];
  for (const [slug, days] of wanted) {
    const doc = existing.get(slug);
    if (!doc) continue;
    if (JSON.stringify(doc.data().days || null) !== JSON.stringify(days)) writes.push({ ref: doc.ref, slug, days });
  }
  const clears = snap.docs.filter((d) => !wanted.has(d.id) && Array.isArray(d.data().days)).map((d) => ({ ref: d.ref, slug: d.id }));

  console.log(`Project: ${projectName}   Mode: ${apply ? 'APPLY' : 'dry run (no writes)'}`);
  console.log(`Days: ${data.days.length}   Species with a day of their own: ${wanted.size} of ${existing.size}`);
  console.log(`To write: ${writes.length}${writes.length ? '  ' + writes.map((w) => w.slug).join(', ') : ''}`);
  console.log(`To clear (back to ${data.default.name}): ${clears.length}${clears.length ? '  ' + clears.map((c) => c.slug).join(', ') : ''}`);
  if (missing.length) console.log(`Not imported yet (skipped): ${missing.join(', ')}`);
  if (!apply) { console.log('\nDry run only: nothing was written. Re-run with --apply to write.'); return; }

  const updates = [...writes.map((w) => [w.ref, { days: w.days }]), ...clears.map((c) => [c.ref, { days: FieldValue.delete() }])];
  for (let i = 0; i < updates.length; i += 400) {
    const batch = db.batch();
    for (const [ref, data] of updates.slice(i, i + 400)) batch.update(ref, data);
    await batch.commit();
  }
  console.log(`\nApplied: ${writes.length} written, ${clears.length} cleared.`);
})().catch((e) => { console.error(e); process.exit(1); });
