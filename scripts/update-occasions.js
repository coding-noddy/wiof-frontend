/**
 * Review and correct existing Environment Calendar occasions
 * ==========================================================
 * Reads scripts/data/occasion-reviews-<date>.json:
 *   { "reviews": [ { "match": { "month": 11, "day": "2", "occasion": "<current name>" },
 *                    "set": { "fact": "...", "factSource": "https://...", ... },
 *                    "verifiedBy": [ ... ] } ] }
 * Each entry is found by its month, day and current name (doc ids differ between
 * staging and prod), and only the fields in "set" change. A fact with a source is
 * saved as 'reviewed', so Today on WIOF shows it with a "Source" link.
 * Allowed fields: occasion, description, showMoreLink, fact, factSource.
 *
 * Before writing, it saves the old values to scripts/backups/occasion-reviews-<project>-<time>.json
 * (git-ignored). Dry run by default; nothing is written without --apply.
 *   node scripts/update-occasions.js --project staging scripts/data/occasion-reviews-2026-12-08.json
 *   node scripts/update-occasions.js --project staging scripts/data/occasion-reviews-2026-12-08.json --apply
 */
const path = require('path');
const fs = require('fs');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = { staging: { key: 'service-account.json' }, prod: { key: 'service-account.prod.json' } };
const FIELDS = ['occasion', 'description', 'showMoreLink', 'fact', 'factSource'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectName = args[args.indexOf('--project') + 1];
const project = PROJECTS[projectName];
const file = args.find((a, i) => a.endsWith('.json') && args[i - 1] !== '--project');
if (!project || args.indexOf('--project') === -1 || !file) {
  console.error('Usage: node scripts/update-occasions.js --project staging|prod <occasion-reviews.json> [--apply]');
  process.exit(1);
}
const { reviews } = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));

const problems = [];
for (const r of reviews || []) {
  const m = r.match || {};
  const p = (msg) => problems.push(`${m.day}/${+m.month + 1} ${m.occasion || '?'}: ${msg}`);
  if (!Number.isInteger(m.month) || !m.day || !m.occasion) p('match needs month (0-11), day and occasion');
  const bad = Object.keys(r.set || {}).filter((k) => !FIELDS.includes(k));
  if (bad.length) p(`cannot set ${bad.join(', ')}`);
  for (const k of ['showMoreLink', 'factSource']) if (r.set?.[k] !== undefined && !/^https:\/\//.test(r.set[k])) p(`${k} must be an https link`);
  if (r.set?.fact !== undefined && (!r.set.fact || r.set.fact.length > 300)) p('fact must be 1-300 characters');
  if (!Array.isArray(r.verifiedBy) || !r.verifiedBy.length) p('verifiedBy must list the sources checked');
}
if (!reviews?.length) problems.push('no reviews in the file');
if (problems.length) {
  console.error('Not valid:\n  ' + problems.join('\n  '));
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, project.key))) });
const db = admin.firestore();
const norm = (t) => String(t || '').trim().replace(/\s+/g, ' ').toLowerCase();

(async () => {
  const all = await db.collection('Envcal').get();
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}: ${reviews.length} occasions from ${path.basename(file)}`);
  const plan = [];
  for (const r of reviews) {
    const { month, day, occasion } = r.match;
    const hits = all.docs.filter((d) => +d.data().month === month && String(d.data().day).trim() === day && norm(d.data().occasion) === norm(occasion));
    if (hits.length !== 1) { console.error(`  ${day} ${MONTHS[month]} "${occasion}": found ${hits.length} matches; nothing written`); process.exit(1); }
    const doc = hits[0], old = doc.data();
    const update = { ...r.set };
    const fact = update.fact !== undefined ? update.fact : old.fact;
    const source = update.factSource !== undefined ? update.factSource : old.factSource;
    if (fact && /^https:\/\//.test(source || '')) update.factStatus = 'reviewed';
    update.updatedBy = 'scripts/update-occasions.js';
    const changed = Object.keys(r.set).filter((k) => old[k] !== r.set[k]);
    console.log(`  ${day} ${MONTHS[month]} ${occasion}: ${changed.length ? changed.join(', ') : 'no text change'}${update.factStatus ? ' -> reviewed' : ''}`);
    plan.push({ doc, old, update });
  }
  if (!apply) { console.log('Dry run only: add --apply to write.'); return; }
  const dir = path.join(__dirname, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const backup = path.join(dir, `occasion-reviews-${projectName}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(backup, JSON.stringify(plan.map(({ doc, old }) => ({ id: doc.id, before: Object.fromEntries([...FIELDS, 'factStatus'].map((k) => [k, old[k] ?? null])) })), null, 2));
  for (const { doc, update } of plan) await doc.ref.update(update);
  console.log(`Done. Old values saved to ${backup}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
