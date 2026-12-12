/**
 * Unpublish (or republish) chosen blogs
 * =====================================
 * Sets unpublished: true on the blogs listed in a file such as
 * scripts/data/unpublish-blogs-<date>.json, the same as Admin → Blogs → Unpublish:
 *   { "blogs": [ { "id": "<Blogs doc id>", "title": "...", "reason": "..." } ] }
 * The title must match the blog's title (a guard against hiding the wrong doc).
 *
 * Nothing is deleted: the doc, its images and readers' saves stay. The
 * onBlogWritten function removes the blog's blog_summaries card, so it leaves
 * every list and suggestion, and its page shows "not available".
 * With --republish, the same blogs are shown again.
 *
 * Dry run by default; nothing is written without --apply.
 *   node scripts/unpublish-blogs.js --project staging scripts/data/unpublish-blogs-2026-12-12.json
 *   node scripts/unpublish-blogs.js --project staging scripts/data/unpublish-blogs-2026-12-12.json --apply
 *   node scripts/unpublish-blogs.js --project staging scripts/data/unpublish-blogs-2026-12-12.json --republish --apply
 */
const path = require('path');
const fs = require('fs');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = { staging: { key: 'service-account.json' }, prod: { key: 'service-account.prod.json' } };
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const republish = args.includes('--republish');
const projectName = args[args.indexOf('--project') + 1];
const project = PROJECTS[projectName];
const file = args.find((a, i) => a.endsWith('.json') && args[i - 1] !== '--project');
if (!project || args.indexOf('--project') === -1 || !file) {
  console.error('Usage: node scripts/unpublish-blogs.js --project staging|prod <unpublish-blogs.json> [--republish] [--apply]');
  process.exit(1);
}
const { blogs } = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
if (!Array.isArray(blogs) || !blogs.length) {
  console.error('No blogs in the file');
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, project.key))) });
const db = admin.firestore();
const norm = (t) => String(t || '').trim().replace(/\s+/g, ' ').toLowerCase();

(async () => {
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}: ${republish ? 'republish' : 'unpublish'} ${blogs.length} blogs`);
  const targets = [];
  for (const b of blogs) {
    const doc = await db.collection('Blogs').doc(b.id).get();
    if (!doc.exists) { console.error(`  not found: ${b.id} (${b.title}); nothing written`); process.exit(1); }
    if (norm(doc.data().title) !== norm(b.title)) { console.error(`  title mismatch for ${b.id}: "${doc.data().title}" vs "${b.title}"; nothing written`); process.exit(1); }
    const now = doc.data().unpublished === true;
    console.log(`  ${now === !republish ? 'already ' + (now ? 'unpublished' : 'published') : (republish ? 'republish' : 'unpublish')}: [${doc.data().category}] ${doc.data().title.trim()}${b.reason ? ` (${b.reason})` : ''}`);
    if (now !== !republish) targets.push(doc.ref);
  }
  if (!apply) { console.log('Dry run only: add --apply to write.'); return; }
  for (const ref of targets) {
    await ref.update({ unpublished: !republish, unpublishedAt: republish ? null : Date.now(), updatedBy: 'scripts/unpublish-blogs.js' });
  }
  console.log(`Done: ${targets.length} blogs ${republish ? 'republished' : 'unpublished'}.`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
