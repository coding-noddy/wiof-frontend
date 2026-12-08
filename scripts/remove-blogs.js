/**
 * Remove chosen blogs (backed up first)
 * =====================================
 * Removes the blogs listed in a file such as scripts/data/remove-blogs-<date>.json:
 *   { "remove": [ { "id": "<Blogs doc id>", "title": "...", "reason": "..." } ] }
 * The title must match the blog's title (a guard against removing the wrong doc).
 *
 * Before deleting, it saves each blog doc, its cover and the inline images it uses,
 * and any user_saved_content entries that point to it, in
 * scripts/backups/blogs-archive-<project>-<time>/ (git-ignored). Then it deletes the
 * blog (the onBlogWritten function removes its blog_summaries card), those
 * user_saved_content entries, and its images unless another blog still uses them.
 *
 * Dry run by default; nothing is deleted without --apply.
 *   node scripts/remove-blogs.js --project staging scripts/data/remove-blogs-2026-12-08.json
 *   node scripts/remove-blogs.js --project staging scripts/data/remove-blogs-2026-12-08.json --apply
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
const file = args.find((a, i) => a.endsWith('.json') && args[i - 1] !== '--project');
if (!project || args.indexOf('--project') === -1 || !file) {
  console.error('Usage: node scripts/remove-blogs.js --project staging|prod <remove-blogs.json> [--apply]');
  process.exit(1);
}
const { remove } = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));

admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, project.key))), storageBucket: project.bucket });
const db = admin.firestore();
const bucket = admin.storage().bucket();

/** Storage paths (blog-images/...) of the images a blog uses: its cover and inline images. */
function imagePaths(blog) {
  const paths = new Set();
  if (blog.imageName) paths.add(`blog-images/${blog.imageName}`);
  for (const m of String(blog.content || '').matchAll(/\/o\/(blog-images%2F[^?"'&\s]+)/g)) paths.add(decodeURIComponent(m[1]));
  return paths;
}

(async () => {
  const all = await db.collection('Blogs').get();
  const byId = new Map(all.docs.map((d) => [d.id, d]));
  const norm = (t) => String(t || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const targets = [];
  for (const r of remove || []) {
    const d = byId.get(r.id);
    if (!d) { console.error(`  not found: ${r.id} (${r.title})`); process.exit(1); }
    if (norm(d.data().title) !== norm(r.title)) { console.error(`  title mismatch for ${r.id}: "${d.data().title}" vs "${r.title}"`); process.exit(1); }
    targets.push({ doc: d, reason: r.reason });
  }
  const removing = new Set(targets.map((t) => t.doc.id));
  const stillUsed = new Set();
  for (const d of all.docs) if (!removing.has(d.id)) imagePaths(d.data()).forEach((p) => stillUsed.add(p));

  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}: ${all.size} blogs, removing ${targets.length}, keeping ${all.size - targets.length}`);
  const plan = [];
  for (const t of targets) {
    const x = t.doc.data();
    const saved = await db.collection('user_saved_content').where('contentId', '==', t.doc.id).get();
    const images = [...imagePaths(x)];
    plan.push({ t, x, saved, images });
    console.log(`  remove [${x.category}] ${x.title.trim()} (${x.author}), ${images.length} images, saved by ${saved.size}: ${t.reason}`);
  }
  if (!apply) {
    console.log('Dry run only: add --apply to back up and remove.');
    return;
  }

  const dir = path.join(__dirname, 'backups', `blogs-archive-${projectName}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  fs.mkdirSync(path.join(dir, 'images'), { recursive: true });
  const archive = [];
  for (const { t, x, saved, images } of plan) {
    const imagesSaved = [];
    for (const p of images) {
      const f = bucket.file(p);
      if ((await f.exists())[0]) {
        const local = path.join(dir, 'images', p.replace(/\//g, '__'));
        await f.download({ destination: local });
        imagesSaved.push(p);
      }
    }
    archive.push({ id: t.doc.id, reason: t.reason, data: x, imagesSaved, savedContent: saved.docs.map((s) => ({ id: s.id, data: s.data() })) });
  }
  fs.writeFileSync(path.join(dir, 'blogs.json'), JSON.stringify({ project: projectName, removedAt: new Date().toISOString(), blogs: archive }, null, 2));
  console.log(`Backed up ${archive.length} blogs and ${archive.reduce((n, a) => n + a.imagesSaved.length, 0)} images to ${dir}`);

  for (const a of archive) {
    for (const s of a.savedContent) await db.collection('user_saved_content').doc(s.id).delete();
    await db.collection('Blogs').doc(a.id).delete();
    for (const p of a.imagesSaved) {
      if (!stillUsed.has(p)) await bucket.file(p).delete().catch((e) => console.warn(`  image ${p}: ${e.message}`));
    }
  }
  console.log(`Removed ${archive.length} blogs. ${all.size - archive.length} remain.`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
