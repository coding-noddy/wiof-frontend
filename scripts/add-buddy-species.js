/**
 * Add WIOF Buddy species
 * ======================
 * Takes a reviewed catalogue (scripts/data/buddy-catalogue-<date>.json, made by
 * build-buddy-catalogue.js) and, for every entry marked ok:
 *   1. downloads its Wikimedia Commons photo once into scripts/.cache/buddy/;
 *   2. makes three images with sharp:
 *        card.webp    800px wide, for the buddy page and the share card
 *        og.jpg       1200×630, for link previews
 *        avatar.webp  256×256, for the home-page buddy and the Passport photo
 *   3. with --apply: uploads them to Storage buddy-species/<slug>/ and writes
 *      buddy_species/<slug>.
 *
 * Re-running is safe: an existing species keeps its claimed flag and its
 * random pick order (rand); only its facts and images are refreshed.
 * A species that is no longer ok in the catalogue is left as it is (use
 * Admin → Buddy or --deactivate to take one out).
 *
 * Dry run by default (downloads and resizes locally, writes nothing remote).
 *   node scripts/add-buddy-species.js --project staging scripts/data/buddy-catalogue-2026-12-13.json
 *   node scripts/add-buddy-species.js --project staging scripts/data/buddy-catalogue-2026-12-13.json --apply
 *   ... --only 4,121          just these list numbers
 *   ... --sheets              also write contact sheets (scripts/.cache/buddy/sheets/) to check the photos by eye
 *   ... --facts-only          refresh the words (names, status, story) of species already imported; photos untouched
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sharp = require(path.join(__dirname, 'node_modules', 'sharp'));
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = {
  staging: { key: 'service-account.json', bucket: 'wiof-staging.appspot.com' },
  prod: { key: 'service-account.prod.json', bucket: 'wiof-production.appspot.com' }
};
const UA = 'species-catalogue-script/1.0';
const CACHE = path.join(__dirname, '.cache', 'buddy');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const sheets = args.includes('--sheets');
const factsOnly = args.includes('--facts-only');
const projectName = args.includes('--project') ? args[args.indexOf('--project') + 1] : null;
const project = PROJECTS[projectName];
const file = args.find((a, i) => a.endsWith('.json') && args[i - 1] !== '--project');
const only = args.includes('--only') ? new Set(args[args.indexOf('--only') + 1].split(',').map(Number)) : null;
if (!project || !file) {
  console.error('Usage: node scripts/add-buddy-species.js --project staging|prod <buddy-catalogue.json> [--only 1,2] [--sheets] [--facts-only] [--apply]');
  process.exit(1);
}

async function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) return false;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
      if (r.ok) {
        const buf = Buffer.from(await r.arrayBuffer());
        if (!/^image\//.test(r.headers.get('content-type') || '')) throw new Error(`not an image: ${r.headers.get('content-type')}`);
        fs.writeFileSync(dest, buf);
        return true;
      }
      if (r.status !== 429 && r.status < 500) throw new Error(`HTTP ${r.status}`);
      // Wikimedia asks us to slow down: wait as long as it says, or a good while.
      const wait = Number(r.headers.get('retry-after')) || 30;
      await sleep(wait * 1000 * (attempt + 1));
      continue;
    } catch (e) {
      if (attempt === 4) throw e;
    }
    await sleep(5000 * (attempt + 1));
  }
  throw new Error(`could not download ${url}`);
}

async function makeImages(src, dir) {
  const img = sharp(src, { failOn: 'none' }).rotate();
  const meta = await img.metadata();
  await img.clone().resize({ width: 800, withoutEnlargement: false }).webp({ quality: 78 }).toFile(path.join(dir, 'card.webp'));
  await img.clone().resize(1200, 630, { fit: 'cover', position: sharp.strategy.attention }).jpeg({ quality: 80, mozjpeg: true }).toFile(path.join(dir, 'og.jpg'));
  await img.clone().resize(256, 256, { fit: 'cover', position: sharp.strategy.attention }).webp({ quality: 80 }).toFile(path.join(dir, 'avatar.webp'));
  return { width: meta.width, height: meta.height };
}

async function contactSheets(entries) {
  const out = path.join(CACHE, 'sheets');
  fs.mkdirSync(out, { recursive: true });
  const W = 200, H = 180, cols = 8, perSheet = 48;
  for (let s = 0; s < entries.length; s += perSheet) {
    const batch = entries.slice(s, s + perSheet);
    const tiles = [];
    for (const [i, e] of batch.entries()) {
      const x = (i % cols) * W, y = Math.floor(i / cols) * H;
      const label = `${e.no} ${e.commonName}`.replace(/&/g, '&amp;').replace(/</g, '&lt;').slice(0, 26);
      tiles.push({ input: Buffer.from(`<svg width="${W}" height="22"><rect width="100%" height="100%" fill="#222"/><text x="4" y="15" font-size="12" fill="#fff" font-family="Arial">${label}</text></svg>`), left: x, top: y });
      tiles.push({ input: await sharp(path.join(CACHE, e.slug, 'card.webp')).resize(W, H - 22, { fit: 'contain', background: '#eee' }).toBuffer(), left: x, top: y + 22 });
    }
    const name = path.join(out, `sheet-${String(s / perSheet + 1).padStart(2, '0')}.jpg`);
    await sharp({ create: { width: cols * W, height: Math.ceil(batch.length / cols) * H, channels: 3, background: '#fff' } })
      .composite(tiles).jpeg({ quality: 78 }).toFile(name);
    console.log('  sheet', path.relative(process.cwd(), name));
  }
}

(async () => {
  const catalogue = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')).species;
  const entries = catalogue.filter((c) => c.ok && c.photo && (!only || only.has(c.no)));
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}: ${entries.length} species (${catalogue.length - catalogue.filter((c) => c.ok).length} not ok, skipped)`);

  // 1–2. Download and resize (both modes; not needed when only the words change).
  if (!factsOnly) {
    fs.mkdirSync(CACHE, { recursive: true });
    let fetched = 0;
    for (const [i, e] of entries.entries()) {
      const dir = path.join(CACHE, e.slug);
      fs.mkdirSync(dir, { recursive: true });
      const src = path.join(dir, 'source');
      // A different photo picked since the last run: drop the cached one.
      const urlFile = path.join(dir, 'source.url');
      const cachedUrl = fs.existsSync(urlFile) ? fs.readFileSync(urlFile, 'utf8') : null;
      if (cachedUrl && cachedUrl !== e.photo.thumbUrl && fs.existsSync(src)) fs.unlinkSync(src);
      if (await download(e.photo.thumbUrl, src)) { fetched++; fs.writeFileSync(urlFile, e.photo.thumbUrl); await sleep(2000); }
      else if (!cachedUrl) fs.writeFileSync(urlFile, e.photo.thumbUrl);
      if (!fs.existsSync(path.join(dir, 'avatar.webp')) || fs.statSync(src).mtimeMs > fs.statSync(path.join(dir, 'avatar.webp')).mtimeMs) await makeImages(src, dir);
      if ((i + 1) % 25 === 0) console.log(`  images ${i + 1}/${entries.length} (${fetched} downloaded)`);
    }
    console.log(`Images ready: ${entries.length} (${fetched} downloaded now, the rest from the cache)`);
  }
  if (sheets) await contactSheets(entries);

  if (!apply) {
    console.log('Dry run only: add --apply to upload and write.');
    return;
  }

  // 3. Upload and write.
  admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, project.key))), storageBucket: project.bucket });
  const db = admin.firestore();
  const bucket = admin.storage().bucket();
  const url = (objectPath, token) => `https://firebasestorage.googleapis.com/v0/b/${project.bucket}/o/${encodeURIComponent(objectPath)}?alt=media&token=${token}`;
  async function upload(local, objectPath, contentType) {
    const f = bucket.file(objectPath);
    const [exists] = await f.exists();
    let token = exists ? String((await f.getMetadata())[0].metadata?.firebaseStorageDownloadTokens || '').split(',')[0] : '';
    if (!token) token = crypto.randomUUID();
    await bucket.upload(local, { destination: objectPath, metadata: { contentType, cacheControl: 'public, max-age=31536000', metadata: { firebaseStorageDownloadTokens: token } } });
    return url(objectPath, token);
  }

  let created = 0, updated = 0, skipped = 0;
  for (const [i, e] of entries.entries()) {
    const dir = path.join(CACHE, e.slug);
    const base = `buddy-species/${e.slug}`;
    const ref = db.collection('buddy_species').doc(e.slug);
    // --facts-only: refresh the words of species already imported, keeping their photos.
    if (factsOnly && !(await ref.get()).exists) { skipped++; continue; }
    const images = factsOnly ? null : {
      card: await upload(path.join(dir, 'card.webp'), `${base}/card.webp`, 'image/webp'),
      og: await upload(path.join(dir, 'og.jpg'), `${base}/og.jpg`, 'image/jpeg'),
      avatar: await upload(path.join(dir, 'avatar.webp'), `${base}/avatar.webp`, 'image/webp')
    };
    const facts = {
      slug: e.slug,
      no: e.no,
      commonName: e.commonName,
      commonNameHi: e.commonNameHi || null,
      scientificName: e.scientificName,
      group: e.group,
      element: e.element,
      region: e.region || null,
      rank: e.rank || null,
      iucn: e.iucn ? { code: e.iucn.code, label: e.iucn.label, asOf: e.iucn.asOf || null, source: 'Wikidata' } : null,
      wikidataId: e.wikidataId,
      wikipediaUrl: e.wikipediaUrl || null,
      story: e.story ? {
        text: e.story.text, source: e.story.source, title: e.story.title, url: e.story.url,
        licence: e.story.licence, licenceUrl: e.story.licenceUrl, retrieved: e.story.retrieved
      } : null,
      ...(images ? {
        photo: {
          card: images.card, og: images.og, avatar: images.avatar,
          author: e.photo.author, licence: e.photo.licence, licenceUrl: e.photo.licenceUrl || null, sourceUrl: e.photo.sourceUrl
        }
      } : {}),
      factsCheckedAt: admin.firestore.Timestamp.fromDate(new Date(JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')).builtAt)),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    };
    await db.runTransaction(async (t) => {
      const snap = await t.get(ref);
      if (snap.exists) {
        t.update(ref, facts);
        updated++;
      } else {
        t.set(ref, { ...facts, isActive: true, claimed: false, rand: Math.random(), createdAt: admin.firestore.FieldValue.serverTimestamp() });
        created++;
      }
    });
    if ((i + 1) % 25 === 0) console.log(`  written ${i + 1}/${entries.length}`);
  }
  console.log(`Done: ${created} added, ${updated} refreshed${factsOnly ? `, ${skipped} not imported yet (skipped)` : ''}.`);
})().catch((e) => { console.error(e); process.exit(1); });
