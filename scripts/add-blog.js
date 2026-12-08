/**
 * Add (or update) blogs from a batch file
 * =======================================
 * Reads scripts/data/blogs-<date>.json and, for each blog:
 *  - uploads its cover to blog-images/<cover file name> and its inline images to
 *    blog-images/inline/<file name>, each with a download token (like the admin editor);
 *  - replaces {{img:<file name>}} in the content with that inline image's URL;
 *  - writes Blogs/<id> with the same fields Admin → Blogs saves. contentDelta is null,
 *    so the blog page shows the HTML content.
 * The onBlogWritten Cloud Function then builds its blog_summaries card and related links.
 *
 * Blogs have no draft state: a written blog is live on that project at once.
 * Re-running updates the same blogs and keeps their original dates.
 *
 * Dry run by default; nothing is written without --apply.
 *   node scripts/add-blog.js --project staging scripts/data/blogs-2026-12-08.json
 *   node scripts/add-blog.js --project staging scripts/data/blogs-2026-12-08.json --apply
 *
 * Each blog: id, title, author, aboutAuthor, category (Air|Water|Earth|Energy|Spirit),
 * subCategory, shortDescription, cover (path), images (paths, optional), content (HTML),
 * verifiedBy (what each claim was checked against; not written to Firestore).
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = {
  staging: { key: 'service-account.json', bucket: 'wiof-staging.appspot.com' },
  prod: { key: 'service-account.prod.json', bucket: 'wiof-production.appspot.com' }
};
const CATEGORIES = ['Air', 'Water', 'Earth', 'Energy', 'Spirit'];
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectName = args[args.indexOf('--project') + 1];
const project = PROJECTS[projectName];
const file = args.find((a, i) => a.endsWith('.json') && args[i - 1] !== '--project');
if (!project || args.indexOf('--project') === -1 || !file) {
  console.error('Usage: node scripts/add-blog.js --project staging|prod <blogs.json> [--apply]');
  process.exit(1);
}
const root = path.join(__dirname, '..');
const { blogs } = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));

const slugOf = (title) => title.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').substring(0, 80);

const problems = [];
for (const b of blogs || []) {
  const p = (m) => problems.push(`${b.id || '?'}: ${m}`);
  if (!/^blog-[a-z0-9-]{3,80}$/.test(b.id || '')) p('id must look like blog-<date>-<words>');
  if (!b.title || b.title.length > 150) p('title is required (at most 150 characters)');
  if (!b.author || !b.aboutAuthor) p('author and aboutAuthor are required');
  if (!CATEGORIES.includes(b.category)) p(`category must be one of ${CATEGORIES.join(', ')}`);
  if (!b.shortDescription || b.shortDescription.length > 300) p('shortDescription is required (at most 300 characters)');
  if (!b.content || b.content.length < 1500) p('content looks too short');
  if (/<script|on\w+=|javascript:/i.test(b.content || '')) p('content must not contain scripts or event handlers');
  for (const f of [b.cover, ...(b.images || [])]) if (!f || !fs.existsSync(path.join(root, f))) p(`missing image file ${f}`);
  const used = [...(b.content || '').matchAll(/\{\{img:([^}]+)\}\}/g)].map((m) => m[1]);
  for (const u of used) if (!(b.images || []).some((f) => path.basename(f) === u)) p(`content uses {{img:${u}}} but it is not in images`);
  if (!Array.isArray(b.verifiedBy) || b.verifiedBy.length < 2) p('verifiedBy must list the sources checked');
}
if (!blogs?.length) problems.push('no blogs in the file');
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
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(objectPath)}?alt=media&token=${token}`;
}

(async () => {
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}: ${blogs.length} blogs from ${path.basename(file)}`);
  for (const b of blogs) {
    const old = await db.collection('Blogs').doc(b.id).get();
    const words = b.content.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
    console.log(`  ${old.exists ? 'update' : 'add   '} [${b.category}] ${b.title} (${words} words, ${(b.images || []).length} inline images) /blog/${slugOf(b.title)}`);
    if (!apply) continue;
    let content = b.content;
    for (const img of b.images || []) {
      const url = await upload(img, `blog-images/inline/${path.basename(img)}`);
      content = content.split(`{{img:${path.basename(img)}}}`).join(url);
    }
    await upload(b.cover, `blog-images/${path.basename(b.cover)}`);
    const now = Date.now();
    await db.collection('Blogs').doc(b.id).set({
      title: b.title,
      slug: slugOf(b.title),
      author: b.author,
      aboutAuthor: b.aboutAuthor,
      category: b.category,
      subCategory: b.subCategory || '',
      imageName: path.basename(b.cover),
      shortDescription: b.shortDescription,
      content,
      contentDelta: null,
      externalUrl: '',
      submitDate: old.exists ? old.data().submitDate || now : now,
      publishDate: old.exists ? old.data().publishDate || now : now,
      relatedContent: old.exists ? old.data().relatedContent || [] : [],
      relatedKeys: old.exists ? old.data().relatedKeys || [] : [],
      updatedBy: 'scripts/add-blog.js'
    });
  }
  console.log(apply ? 'Done.' : 'Dry run only: add --apply to write.');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
