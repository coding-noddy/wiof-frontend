/**
 * Add (or update) Take Action catalogue actions from a batch file
 * ===============================================================
 * Reads scripts/data/actions-<date>.json and writes each action to actions/<id>,
 * with the fields Admin → Take Action saves. New actions are active at once.
 * Re-running updates the same actions: it keeps createdAt/createdBy, keeps the
 * admin's isActive and isFeatured choices, and bumps version (as an admin edit does).
 * To turn an action off, set "isActive": false in the file (it is hidden, not deleted,
 * so people who marked it done keep their record).
 *
 * Every action needs evidence (shown on its card) and verifiedBy (kept in the file,
 * not written). No impact figures: add those only with an honest, sourced number.
 *
 * Dry run by default; nothing is written without --apply.
 *   node scripts/add-action.js --project staging scripts/data/actions-2026-12-08.json
 *   node scripts/add-action.js --project staging scripts/data/actions-2026-12-08.json --apply
 */
const path = require('path');
const fs = require('fs');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = {
  staging: { key: 'service-account.json' },
  prod: { key: 'service-account.prod.json' }
};
const ELEMENTS = ['air', 'water', 'earth', 'energy', 'spirit'];
const ENUMS = {
  actionType: ['PERSONAL', 'NATURE', 'COMMUNITY', 'EVENT'],
  repeatType: ['ONCE', 'DAILY', 'REPEATABLE', 'OCCASIONAL'],
  difficulty: ['VERY_EASY', 'EASY', 'MODERATE'],
  completionType: ['SELF_REPORTED']
};
const LEVELS = ['OFFICIAL_SUPPORT', 'WIDELY_ACCEPTED', 'WIOF_CURATED'];
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectName = args[args.indexOf('--project') + 1];
const project = PROJECTS[projectName];
const file = args.find((a, i) => a.endsWith('.json') && args[i - 1] !== '--project');
if (!project || args.indexOf('--project') === -1 || !file) {
  console.error('Usage: node scripts/add-action.js --project staging|prod <actions.json> [--apply]');
  process.exit(1);
}
const { actions } = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));

const problems = [];
for (const a of actions || []) {
  const p = (m) => problems.push(`${a.id || '?'}: ${m}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+){1,12}$/.test(a.id || '')) p('id must be a lower-case slug');
  if (!a.title || a.title.length > 80) p('title is required (at most 80 characters)');
  if (!a.shortDescription || !a.description) p('shortDescription and description are required');
  if (!Array.isArray(a.instructions) || !a.instructions.length) p('instructions are required');
  if (!Array.isArray(a.elementIds) || !a.elementIds.length || a.elementIds.some((e) => !ELEMENTS.includes(e))) p(`elementIds must be from ${ELEMENTS.join(', ')}`);
  for (const [k, vals] of Object.entries(ENUMS)) if (!vals.includes(a[k])) p(`${k} must be one of ${vals.join(', ')}`);
  if (!Number.isInteger(a.estimatedDurationMinutes) || a.estimatedDurationMinutes < 1) p('estimatedDurationMinutes must be a whole number of minutes');
  if (!Number.isInteger(a.displayOrder)) p('displayOrder is required');
  if (!a.iconName) p('iconName is required');
  const e = a.evidence || {};
  if (!LEVELS.includes(e.level) || !e.sourceOrganization || !e.sourceTitle || !/^https:\/\//.test(e.sourceUrl || '') || !e.rationale || !/^\d{4}-\d{2}-\d{2}$/.test(e.reviewedAt || '')) p('evidence needs level, sourceOrganization, sourceTitle, an https sourceUrl, rationale and reviewedAt (YYYY-MM-DD)');
  if (!Array.isArray(a.verifiedBy) || !a.verifiedBy.length) p('verifiedBy must list the sources checked');
}
if (!actions?.length) problems.push('no actions in the file');
if (problems.length) {
  console.error('Not valid:\n  ' + problems.join('\n  '));
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, project.key))) });
const db = admin.firestore();

(async () => {
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}: ${actions.length} actions from ${path.basename(file)}`);
  const all = await db.collection('actions').get();
  for (const a of actions) {
    const old = await db.collection('actions').doc(a.id).get();
    const dup = all.docs.find((d) => d.id !== a.id && String(d.data().title || '').trim().toLowerCase() === a.title.trim().toLowerCase());
    if (dup) { console.error(`  "${a.title}" already exists as ${dup.id}; not adding a duplicate`); process.exit(1); }
    const clash = all.docs.find((d) => d.id !== a.id && d.data().isActive && d.data().displayOrder === a.displayOrder);
    console.log(`  ${old.exists ? 'update' : 'add   '} #${a.displayOrder} [${a.elementIds.join('/')}] ${a.title} (${a.evidence.level})${a.isActive === false ? " TURNED OFF" : ""}${clash ? ` (same displayOrder as ${clash.id})` : ''}`);
    if (!apply) continue;
    const { verifiedBy, ...fields } = a;
    const prev = old.exists ? old.data() : null;
    const now = admin.firestore.FieldValue.serverTimestamp();
    await db.collection('actions').doc(a.id).set({
      ...fields,
      media: fields.media || null,
      safetyNotes: fields.safetyNotes || [],
      accessibilityNotes: fields.accessibilityNotes || [],
      tags: fields.tags || [],
      isActive: fields.isActive === false ? false : prev ? prev.isActive !== false : true,
      isFeatured: prev ? !!prev.isFeatured : !!fields.isFeatured,
      relatedContent: prev ? prev.relatedContent || [] : [],
      relatedKeys: prev ? prev.relatedKeys || [] : [],
      version: prev ? (prev.version || 1) + 1 : 1,
      createdAt: prev ? prev.createdAt : now,
      createdBy: prev ? prev.createdBy : 'scripts/add-action.js',
      updatedAt: now,
      updatedBy: 'scripts/add-action.js'
    });
  }
  console.log(apply ? 'Done.' : 'Dry run only: add --apply to write.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
