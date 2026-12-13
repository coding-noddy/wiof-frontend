/**
 * Build the WIOF Buddy catalogue (review file only)
 * ================================================
 * Reads a species list (scripts/data/buddy-species-<name>.json) and, for each
 * species, looks up public open data:
 *   - Wikidata: the taxon, its rank, IUCN Red List status, photo (P18),
 *     English Wikipedia article (and its opening, for the buddy page) and Hindi name;
 *   - Wikimedia Commons: the photo's licence, author and source page.
 *
 * Writes scripts/data/buddy-catalogue-<date>.json for a person to review.
 * It never writes to Firestore or Storage: scripts/add-buddy-species.js does
 * that, and only for entries marked ok.
 *
 * A photo is accepted only under CC0, public domain, CC BY or CC BY-SA, read
 * from Commons (never guessed). Anything else is marked for review.
 *
 *   node scripts/build-buddy-catalogue.js scripts/data/buddy-species-2027.json
 */
const fs = require('fs');
const path = require('path');

const UA = 'species-catalogue-script/1.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const IUCN = {
  Q237350: { code: 'EX', label: 'Extinct' },
  Q239509: { code: 'EW', label: 'Extinct in the Wild' },
  Q219127: { code: 'CR', label: 'Critically Endangered' },
  Q11394: { code: 'EN', label: 'Endangered' },
  Q96377276: { code: 'EN', label: 'Endangered' },
  Q278113: { code: 'VU', label: 'Vulnerable' },
  Q719675: { code: 'NT', label: 'Near Threatened' },
  Q211005: { code: 'LC', label: 'Least Concern' },
  Q3245245: { code: 'DD', label: 'Data Deficient' }
};
const RANK = { Q7432: 'species', Q68947: 'subspecies' };

const LICENCE_OK = /^(cc0|cc[- ]zero|public domain|pd\b.*|cc by(-sa)? \d(\.\d)?.*)$/i;

/** The WIOF element a species belongs to: birds and pollinators fly (Air); sea and freshwater life is Water; the rest is Earth. */
const MARINE = /ocean|sea\b|seas\b|pacific|atlantic|indian ocean|reef|coast|arctic ocean|antarctic|polar waters|worldwide oceans|mediterranean|caribbean|gulf/i;
const FRESHWATER_NAMES = /dolphin|otter|salmon|trout|carp|catfish|frog|toad|salamander|newt|axolotl|crocodile|gharial|turtle|terrapin|hippo|beaver|platypus|eel|crab|shrimp|mussel|oyster/i;
const FLYING_INVERTEBRATES = /bee|butterfly|moth|wasp|dragonfly|damselfly|mayfly|beetle|ladybird|hoverfly|firefly/i;
function elementFor(s) {
  const name = `${s.commonName} ${s.region || ''}`;
  if (s.group === 'Bird') return 'air';
  if (s.group === 'Fish' || s.group === 'Amphibian') return 'water';
  if (s.group === 'Invertebrate') {
    if (FLYING_INVERTEBRATES.test(s.commonName)) return 'air';
    if (MARINE.test(name) || FRESHWATER_NAMES.test(s.commonName)) return 'water';
    return 'earth';
  }
  if (/bat\b|flying fox|flying squirrel/i.test(s.commonName)) return 'air';
  if (MARINE.test(s.region || '') || /whale|dolphin|porpoise|seal\b|sea lion|walrus|manatee|dugong|sea otter|sea turtle|sea snake|marine iguana/i.test(s.commonName)) return 'water';
  if (FRESHWATER_NAMES.test(s.commonName) && s.group !== 'Mammal') return 'water';
  if (/otter|hippo|beaver|platypus|river dolphin/i.test(s.commonName)) return 'water';
  return 'earth';
}

function slugify(name) {
  return name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[()']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

const stripHtml = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

async function getJson(url) {
  for (let attempt = 0; attempt < 4; attempt++) {
    let r;
    try {
      r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
    } catch (e) {
      await sleep(3000 * (attempt + 1));
      continue;
    }
    if (r.ok) return r.json();
    if (r.status === 429 || r.status >= 500) { await sleep(3000 * (attempt + 1)); continue; }
    throw new Error(`${r.status} for ${url.slice(0, 120)}`);
  }
  throw new Error(`gave up on ${url.slice(0, 120)}`);
}

async function sparql(query) {
  const j = await getJson('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query));
  return j.results.bindings;
}

/** Wikidata facts for a batch of scientific names. */
async function lookupNames(names) {
  const values = names.map((n) => JSON.stringify(n)).join(' ');
  const rows = await sparql(`SELECT ?name ?s ?rank ?status ?img ?wpTitle ?hi ?en WHERE {
    VALUES ?name { ${values} } ?s wdt:P225 ?name.
    OPTIONAL { ?s wdt:P105 ?rank }
    OPTIONAL { ?s wdt:P141 ?status }
    OPTIONAL { ?s wdt:P18 ?img }
    OPTIONAL { ?wp schema:about ?s; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?wpTitle }
    OPTIONAL { ?s rdfs:label ?hi FILTER(lang(?hi) = 'hi') }
    OPTIONAL { ?s rdfs:label ?en FILTER(lang(?en) = 'en') }
  }`);
  return collect(rows, (b) => b.name.value);
}

/** Wikidata facts for given item ids (used when the name lookup found nothing). */
async function lookupIds(ids) {
  const rows = await sparql(`SELECT ?s ?rank ?status ?img ?wpTitle ?hi ?en WHERE {
    VALUES ?s { ${ids.map((i) => 'wd:' + i).join(' ')} }
    OPTIONAL { ?s wdt:P105 ?rank }
    OPTIONAL { ?s wdt:P141 ?status }
    OPTIONAL { ?s wdt:P18 ?img }
    OPTIONAL { ?wp schema:about ?s; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?wpTitle }
    OPTIONAL { ?s rdfs:label ?hi FILTER(lang(?hi) = 'hi') }
    OPTIONAL { ?s rdfs:label ?en FILTER(lang(?en) = 'en') }
  }`);
  return collect(rows, (b) => b.s.value.split('/').pop());
}

function collect(rows, keyOf) {
  const byKey = {};
  for (const b of rows) {
    const key = keyOf(b);
    const qid = b.s.value.split('/').pop();
    const items = byKey[key] || (byKey[key] = {});
    const it = items[qid] || (items[qid] = { qid, rank: null, status: new Set(), images: [], wpTitle: null, hi: null, en: null });
    if (b.rank) it.rank = RANK[b.rank.value.split('/').pop()] || b.rank.value.split('/').pop();
    if (b.status) it.status.add(b.status.value.split('/').pop());
    if (b.img) { const f = decodeURIComponent(b.img.value.split('/').pop()); if (!it.images.includes(f)) it.images.push(f); }
    if (b.wpTitle) it.wpTitle = b.wpTitle.value;
    if (b.hi) it.hi = b.hi.value;
    if (b.en) it.en = b.en.value;
  }
  return byKey;
}

/**
 * The current IUCN status of each item: Wikidata often keeps old and new
 * assessments side by side. Take the preferred statement if there is one,
 * otherwise the newest by its date (point in time, or the date the
 * reference was retrieved).
 */
async function currentStatus(qids) {
  const out = {};
  for (let i = 0; i < qids.length; i += 80) {
    const rows = await sparql(`SELECT ?s ?status ?rank ?when ?retrieved WHERE {
      VALUES ?s { ${qids.slice(i, i + 80).map((q) => 'wd:' + q).join(' ')} }
      ?s p:P141 ?st. ?st ps:P141 ?status; wikibase:rank ?rank.
      FILTER(?rank != wikibase:DeprecatedRank)
      OPTIONAL { ?st pq:P585 ?when }
      OPTIONAL { ?st prov:wasDerivedFrom/pr:P813 ?retrieved }
    }`);
    for (const b of rows) {
      const q = b.s.value.split('/').pop();
      const cand = {
        status: b.status.value.split('/').pop(),
        preferred: b.rank.value.endsWith('PreferredRank'),
        date: (b.when && b.when.value) || (b.retrieved && b.retrieved.value) || ''
      };
      const cur = out[q];
      if (!cur || (cand.preferred && !cur.preferred) || (cand.preferred === cur.preferred && cand.date > cur.date)) out[q] = cand;
    }
    await sleep(800);
  }
  return out;
}

/** The lead photo of English Wikipedia articles (a fallback when the Wikidata photo can't be used). */
async function wikipediaPhotos(titles) {
  const out = {};
  for (let i = 0; i < titles.length; i += 40) {
    const batch = titles.slice(i, i + 40);
    const j = await getJson(`https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages&piprop=name&redirects=1&titles=${encodeURIComponent(batch.join('|'))}`);
    const back = {};
    for (const n of j.query.normalized || []) back[n.to] = n.from;
    for (const r of j.query.redirects || []) back[r.to] = back[r.from] || r.from;
    for (const p of Object.values(j.query.pages || {})) if (p.pageimage) out[back[p.title] || p.title] = p.pageimage.replace(/_/g, ' ');
    await sleep(500);
  }
  return out;
}

/**
 * The opening of each English Wikipedia article, as plain text (CC BY-SA 4.0):
 * shown on the buddy page with credit, so members read its story on WIOF.
 * At most 20 per request (the API's limit for intro extracts).
 */
async function wikipediaIntros(titles) {
  const out = {};
  for (let i = 0; i < titles.length; i += 20) {
    const batch = titles.slice(i, i + 20);
    const j = await getJson(`https://en.wikipedia.org/w/api.php?action=query&format=json&prop=extracts&exintro=1&explaintext=1&exlimit=20&redirects=1&titles=${encodeURIComponent(batch.join('|'))}`);
    const back = {};
    for (const n of j.query.normalized || []) back[n.to] = n.from;
    for (const r of j.query.redirects || []) back[r.to] = back[r.from] || r.from;
    for (const pg of Object.values(j.query.pages || {})) {
      const text = storyText(pg.extract || '');
      if (text) out[back[pg.title] || pg.title] = { text, title: pg.title };
    }
    await sleep(500);
  }
  return out;
}

/** The intro, tidied: whole paragraphs up to about 700 characters, never cut mid-sentence. */
function storyText(extract) {
  const paras = extract.split(/\n+/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x.length > 40);
  let text = '';
  for (const para of paras) {
    if (!text) text = para;
    else if (text.length + para.length < 700) text += '\n\n' + para;
    else break;
  }
  if (text.length > 900) {
    const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) || [text];
    text = '';
    for (const sn of sentences) { if ((text + sn).length > 700 && text) break; text += sn; }
    text = text.trim();
  }
  return text;
}

/** Why a Commons photo can't be used, or null if it can. */
function photoProblem(photo, minSide = 400) {
  if (!photo) return 'photo not found on Commons';
  if (!LICENCE_OK.test(photo.licence || '')) return `licence not accepted: ${photo.licence || 'unknown'}`;
  if (!/^image\/(jpeg|png|webp)$/.test(photo.mime)) return `photo type ${photo.mime}`;
  if (Math.min(photo.width, photo.height) < minSide) return `photo too small (${photo.width}×${photo.height})`;
  if (photo.restrictions) return `photo restrictions: ${photo.restrictions}`;
  if (!photo.author && !/public domain|cc0|^pd/i.test(photo.licence)) return 'photo author missing';
  return null;
}

/** Of several items for one name, the one with the most to show (photo, status, article). */
function bestItem(items) {
  const score = (it) => (it.images.length ? 4 : 0) + (it.status.size ? 2 : 0) + (it.wpTitle ? 1 : 0) + (it.rank ? 1 : 0);
  return Object.values(items || {}).sort((a, b) => score(b) - score(a))[0] || null;
}

async function searchByName(name) {
  const j = await getJson(`https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&limit=5&search=${encodeURIComponent(name)}`);
  const hit = (j.search || []).find((x) => (x.label || '').toLowerCase() === name.toLowerCase() && /species|subspecies|taxon/i.test(x.description || ''));
  return hit ? hit.id : null;
}

/** Licence, author and thumbnail URLs for Commons files, 40 at a time. */
async function commonsInfo(files) {
  const out = {};
  for (let i = 0; i < files.length; i += 40) {
    const batch = files.slice(i, i + 40);
    const titles = batch.map((f) => 'File:' + f).join('|');
    const j = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1200&titles=${encodeURIComponent(titles)}`);
    const norm = {};
    for (const n of j.query.normalized || []) norm[n.to] = n.from;
    for (const p of Object.values(j.query.pages || {})) {
      const ii = p.imageinfo && p.imageinfo[0];
      const asked = (norm[p.title] || p.title).replace(/^File:/, '');
      if (!ii) { out[asked] = null; continue; }
      const m = ii.extmetadata || {};
      out[asked] = {
        file: p.title.replace(/^File:/, ''),
        licence: stripHtml(m.LicenseShortName && m.LicenseShortName.value),
        licenceUrl: stripHtml(m.LicenseUrl && m.LicenseUrl.value) || null,
        author: stripHtml(m.Artist && m.Artist.value).slice(0, 200) || null,
        attributionRequired: m.AttributionRequired ? m.AttributionRequired.value === 'true' : null,
        restrictions: stripHtml(m.Restrictions && m.Restrictions.value) || null,
        sourceUrl: ii.descriptionurl,
        width: ii.width, height: ii.height, mime: ii.mime,
        thumbUrl: ii.thumburl || ii.url
      };
    }
    await sleep(500);
  }
  return out;
}

(async () => {
  const input = process.argv[2];
  if (!input) {
    console.error('Usage: node scripts/build-buddy-catalogue.js scripts/data/buddy-species-<name>.json');
    process.exit(1);
  }
  const list = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8')).species;

  // 1. Wikidata by scientific name, 50 at a time.
  const facts = {};
  const names = [...new Set(list.map((s) => s.scientificName))];
  for (let i = 0; i < names.length; i += 50) {
    Object.assign(facts, await lookupNames(names.slice(i, i + 50)));
    process.stdout.write(`Wikidata ${Math.min(i + 50, names.length)}/${names.length}\r`);
    await sleep(800);
  }
  console.log('');
  // 2. Names it didn't find: search, then read the item by id.
  const missing = names.filter((n) => !facts[n]);
  for (const n of missing) {
    const qid = await searchByName(n);
    if (qid) { const byId = await lookupIds([qid]); if (byId[qid]) facts[n] = byId[qid]; }
    await sleep(500);
  }

  // 3. Commons licences for every first photo.
  const chosen = {};
  for (const n of names) chosen[n] = bestItem(facts[n]);
  // A list entry can name its exact Wikidata item when a scientific name is ambiguous.
  const pinned = list.filter((s) => s.wikidataId);
  if (pinned.length) {
    const byId = await lookupIds(pinned.map((s) => s.wikidataId));
    for (const s of pinned) if (byId[s.wikidataId]) chosen[s.scientificName] = byId[s.wikidataId][s.wikidataId];
  }
  const files = [...new Set(Object.values(chosen).filter((it) => it && it.images.length).map((it) => it.images[0]))];
  const photos = await commonsInfo(files);
  const statuses = await currentStatus([...new Set(Object.values(chosen).filter(Boolean).map((it) => it.qid))]);

  // 3b. Photos that can't be used: try the English Wikipedia article's lead photo.
  const needAlt = names.filter((n) => { const it = chosen[n]; return it && it.wpTitle && photoProblem(it.images.length ? photos[it.images[0]] : null); });
  const altFile = await wikipediaPhotos(needAlt.map((n) => chosen[n].wpTitle));
  const altFiles = [...new Set(Object.values(altFile).filter((f) => !photos[f]))];
  Object.assign(photos, await commonsInfo(altFiles));
  // Photos picked by hand in the list (photoFile) come first.
  const picked = list.filter((s) => s.photoFile).map((s) => s.photoFile).filter((f) => !photos[f]);
  Object.assign(photos, await commonsInfo(picked));
  const photoFor = {};
  for (const n of names) {
    const it = chosen[n];
    if (!it) continue;
    const first = it.images.length ? it.images[0] : null;
    const alt = it.wpTitle ? altFile[it.wpTitle] : null;
    photoFor[n] = first && !photoProblem(photos[first]) ? first : alt && !photoProblem(photos[alt]) ? alt : first || alt || null;
  }

  // 3c. The opening of each Wikipedia article, for "Its story" on the buddy page.
  const intros = await wikipediaIntros([...new Set(Object.values(chosen).filter((it) => it && it.wpTitle).map((it) => it.wpTitle))]);
  const retrieved = new Date().toISOString().slice(0, 10);

  // 4. The review file.
  const slugs = new Set();
  const catalogue = list.map((s) => {
    const it = chosen[s.scientificName];
    const problems = [];
    let slug = slugify(s.commonName);
    if (slugs.has(slug)) { slug = `${slug}-${s.no}`; problems.push('duplicate slug'); }
    slugs.add(slug);
    if (!it) problems.push('not found on Wikidata');
    const st = it ? statuses[it.qid] : null;
    const iucn = st && IUCN[st.status] ? { ...IUCN[st.status], asOf: st.date ? st.date.slice(0, 10) : null } : null;
    if (it && it.rank && it.rank !== 'species') problems.push(`rank: ${it.rank}`);
    if (it && !iucn) problems.push('no IUCN status on Wikidata');
    const file = s.photoFile || (it ? photoFor[s.scientificName] : null);
    const photo = file ? photos[file] : null;
    const pp = file ? photoProblem(photo, s.photoSmallOk ? 300 : 400) : 'no photo on Wikidata or Wikipedia';
    if (pp) problems.push(pp);
    if (s.photoFile) problems.push('photo picked by hand');
    else if (photo && it && file !== it.images[0]) problems.push('photo from the Wikipedia article');
    if (s.hold) problems.push(`on hold: ${s.hold}`);
    // Only a missing taxon or an unusable photo keeps a species out of the import; the rest are notes.
    const blocking = !it || !!pp || !!s.hold;
    return {
      no: s.no,
      slug,
      commonName: s.commonName,
      commonNameHi: it && it.hi ? it.hi : null,
      scientificName: s.scientificName,
      ...(s.listedAs ? { listedAs: s.listedAs } : {}),
      group: s.group,
      element: elementFor(s),
      region: s.region || null,
      rank: it ? it.rank : null,
      iucn,
      wikidataId: it ? it.qid : null,
      wikipediaUrl: it && it.wpTitle ? `https://en.wikipedia.org/wiki/${encodeURIComponent(it.wpTitle.replace(/ /g, '_'))}` : null,
      story: it && it.wpTitle && intros[it.wpTitle] ? {
        text: intros[it.wpTitle].text,
        source: 'Wikipedia',
        title: intros[it.wpTitle].title,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(intros[it.wpTitle].title.replace(/ /g, '_'))}`,
        licence: 'CC BY-SA 4.0',
        licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
        retrieved
      } : null,
      photo: photo ? { file: photo.file, author: photo.author || (/public domain|cc0|^pd/i.test(photo.licence) ? 'Public domain' : null), licence: photo.licence, licenceUrl: photo.licenceUrl, sourceUrl: photo.sourceUrl, thumbUrl: photo.thumbUrl, width: photo.width, height: photo.height } : null,
      ok: !blocking,
      problems
    };
  });

  const date = new Date().toISOString().slice(0, 10);
  const outFile = path.join(__dirname, 'data', `buddy-catalogue-${date}.json`);
  fs.writeFileSync(outFile, JSON.stringify({ builtAt: new Date().toISOString(), source: path.basename(input), species: catalogue }, null, 1) + '\n');

  const count = (f) => catalogue.filter(f).length;
  console.log(`Species: ${catalogue.length}  ready: ${count((c) => c.ok)}  need review: ${count((c) => !c.ok)}`);
  console.log(`With IUCN status: ${count((c) => c.iucn)}  Hindi name: ${count((c) => c.commonNameHi)}  Wikipedia: ${count((c) => c.wikipediaUrl)}  Story: ${count((c) => c.story)}`);
  const byEl = {};
  for (const c of catalogue) byEl[c.element] = (byEl[c.element] || 0) + 1;
  console.log('By element:', JSON.stringify(byEl));
  const lic = {};
  for (const c of catalogue) if (c.photo) lic[c.photo.licence] = (lic[c.photo.licence] || 0) + 1;
  console.log('Photo licences:', JSON.stringify(lic));
  console.log('\nNeed review:');
  for (const c of catalogue.filter((c) => !c.ok)) console.log(`  ${c.no} ${c.commonName}: ${c.problems.join('; ')}`);
  console.log(`\nWrote ${path.relative(process.cwd(), outFile)}`);
})().catch((e) => { console.error(e); process.exit(1); });
