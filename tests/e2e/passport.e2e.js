/**
 * STAGING ONLY end-to-end test for Planet Passport v1 (server-awarded stamps).
 *
 * Creates a TEMPORARY staging account (Admin SDK, staging key only) and
 * deletes it, with everything it wrote, at the end. The permanent test
 * accounts are not touched. Needs site_settings/passport.awardsEnabled = true
 * on staging (docs/PLANET_PASSPORT_V1_RUNBOOK.md, step 5).
 *
 * Checks, through the real deployed triggers and rules:
 *  1. before the first steps: /passport shows the waiting cover and steps;
 *  2. a browser visit to /element/water earns First Drop (element_visit
 *     event → user_metrics → award trigger);
 *  3. a trusted-count change (written as the server would) earns its stamp
 *     exactly once, with a server earnedAt, and choosing elements completes
 *     the five first steps: Earthrise, and the Passport is issued;
 *  4. the booklet then opens with the welcome, and the stamps show;
 *  5. the browser can't write a stamp itself;
 *  6. "Delete my data" keeps stamps; with includePassport it removes them.
 *
 *   npm run e2e:passport
 */
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');
const { BASE, API_KEY, CHROME, OUT, puppeteer } = require('./e2e-config');

const functionsRequire = createRequire(path.resolve(__dirname, '../../functions/package.json'));
const { initializeApp, cert } = functionsRequire('firebase-admin/app');
const { getAuth } = functionsRequire('firebase-admin/auth');
const { getFirestore } = functionsRequire('firebase-admin/firestore');

const keyPath = path.resolve(__dirname, '../../scripts/service-account.json');
const key = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
if (key.project_id !== 'wiof-staging') {
  console.error(`scripts/service-account.json is for ${key.project_id}, not wiof-staging. Refusing to run.`);
  process.exit(2);
}
initializeApp({ credential: cert(key), projectId: 'wiof-staging' });
const db = getFirestore();
const FUNCTIONS = 'https://asia-south1-wiof-staging.cloudfunctions.net';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
let fail = 0;
const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  - ' + info : ''}`); };

async function waitFor(fn, timeoutMs = 30000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await sleep(1000);
  }
  return null;
}

async function idTokenFor(email, password) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true })
  });
  const body = await res.json();
  if (!body.idToken) throw new Error('sign-in failed: ' + JSON.stringify(body.error || body));
  return body.idToken;
}

async function callable(name, idToken, data = {}) {
  const res = await fetch(`${FUNCTIONS}/${name}`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` }, body: JSON.stringify({ data })
  });
  const body = await res.json();
  if (!res.ok || body.error) throw new Error(`${name} failed: ${JSON.stringify(body.error || body)}`);
  return body.result;
}

async function newPage(browser, viewport, errors) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport(viewport);
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)));
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 160)));
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('wiof_launch_ribbon_cut_2027', '1');
    localStorage.setItem('wiof_onboarding_seen', 'true');
    localStorage.setItem('privacyConsentAccepted', 'true');
    localStorage.setItem('wiof_analytics_consent', 'denied');
    localStorage.setItem('subscribed', 'true'); // no newsletter panel: the badge moment would (rightly) wait for it
    sessionStorage.setItem('wiof_buddy_later', '1'); // nor the WIOF Buddy reveal, which the badge moment waits for too
  });
  return page;
}

async function signIn(page, email, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'load', timeout: 90000 });
  await page.waitForSelector('input[name=email]');
  await page.waitForNetworkIdle({ idleTime: 500, timeout: 30000 }).catch(() => {});
  for (let attempt = 1; attempt <= 3; attempt++) {
    for (const sel of ['input[name=email]', 'input[name=password]']) await page.$eval(sel, (el) => { el.value = ''; });
    await page.type('input[name=email]', email);
    await page.type('input[name=password]', password);
    await page.click('.login-submit-btn');
    if (await page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 15000 }).then(() => true, () => false)) return;
  }
  throw new Error('sign-in failed');
}

async function cleanup(uid) {
  for (const collection of ['passport_stamps', 'activity_log', 'user_saved_content', 'user_actions']) {
    const snap = await db.collection(collection).where('userId', '==', uid).get();
    for (const doc of snap.docs) await doc.ref.delete();
  }
  for (const collection of ['passport_holders', 'user_metrics', 'users']) await db.collection(collection).doc(uid).delete();
  await getAuth().deleteUser(uid).catch(() => {});
}

(async () => {
  const flag = await db.collection('site_settings').doc('passport').get();
  if (!(flag.exists && flag.get('awardsEnabled') === true)) {
    console.error('Awards are off on staging (site_settings/passport.awardsEnabled). Switch them on first.');
    process.exit(2);
  }
  const email = `passport-e2e-${Date.now()}@example.com`;
  const password = `Pp-${Math.random().toString(36).slice(2)}-2026!`;
  const user = await getAuth().createUser({ email, password, displayName: 'Passport E2E' });
  const uid = user.uid;
  const stampsOf = async () => (await db.collection('passport_stamps').where('userId', '==', uid).get()).docs.map((d) => d.data());
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
  const errors = [];
  try {
    const token = await idTokenFor(email, password);
    await callable('createUserProfile', token);
    check('temporary account and profile created', (await db.collection('users').doc(uid).get()).exists);

    // 1. Waiting cover.
    const page = await newPage(browser, { width: 1366, height: 900 }, errors);
    await signIn(page, email, password);
    await page.goto(`${BASE}/passport`, { waitUntil: 'load', timeout: 90000 });
    const waiting = await page.waitForSelector('.waiting-steps li', { timeout: 30000 }).then(() => true, () => false);
    check('before the first steps, /passport shows the waiting cover and steps', waiting && !(await page.$('.stage')));
    await page.screenshot({ path: path.join(OUT, 'passport-waiting-desktop.png') });

    // 2. A real browser visit earns First Drop.
    await page.goto(`${BASE}/element/water`, { waitUntil: 'load', timeout: 90000 });
    const visit = await waitFor(async () => (await db.collection('activity_log').doc(`${uid}_element_visit_water`).get()).data());
    check('visiting Water writes one element_visit event, accepted by the server', visit && (await waitFor(async () => {
      const v = (await db.collection('activity_log').doc(`${uid}_element_visit_water`).get()).get('validation');
      return v && v.status === 'accepted';
    })));
    const drop = await waitFor(async () => (await stampsOf()).find((s) => s.stampId === 'water-arrival'));
    check('First Drop is awarded by the server, with a server time', !!drop && !!drop.earnedAt && drop.source === 'trigger');

    // 3. Trusted counts (as the server writes them) and choosing elements: Earthrise.
    await db.collection('user_metrics').doc(uid).set({ qualityReads: 1, videosCompleted: 3, lastEqScore: 64, totalActionsCompleted: 1, uniqueActionsCompleted: 1 }, { merge: true });
    const goodWatch = await waitFor(async () => (await stampsOf()).find((s) => s.stampId === 'good-watch'));
    check('three finished videos earn Good Watch', !!goodWatch);
    check('the Passport is not issued before all five first steps', !(await db.collection('passport_holders').doc(uid).get()).exists);
    await db.collection('users').doc(uid).update({ preferredElements: ['water'] });
    const holder = await waitFor(async () => (await db.collection('passport_holders').doc(uid).get()).data());
    const stamps = await stampsOf();
    check('choosing elements completes the first steps: Earthrise and the Passport is issued', !!holder && stamps.some((s) => s.stampId === 'earthrise'));
    check('each stamp is recorded exactly once', stamps.length === new Set(stamps.map((s) => s.stampId)).size, stamps.map((s) => s.stampId).join(', '));

    // A further write that changes nothing relevant adds no duplicates.
    await db.collection('user_metrics').doc(uid).set({ blogsRead: 2 }, { merge: true });
    await sleep(6000);
    check('a retried or unrelated write adds nothing', (await stampsOf()).length === stamps.length);

    // 3b. The new-badge moment: the browser is still on the Water page, and the issuing moment arrives there, live.
    const moment = await page.waitForSelector('app-badge-moment .moment', { timeout: 30000 }).then(() => true, () => false);
    const momentTitle = moment ? await page.$eval('#badge-moment-title', (el) => el.textContent.trim()) : '';
    check('the issuing moment arrives live on the page the member is on', moment && /issued/i.test(momentTitle) && page.url().includes('/element/water'), momentTitle);
    const momentCount = moment ? await page.$eval('.moment-pager span', (el) => el.textContent.trim()).catch(() => '1 of 1') : '';
    check('several badges come in one moment', /of [2-9]/.test(momentCount), momentCount);
    await sleep(1800);
    await page.screenshot({ path: path.join(OUT, 'passport-moment-desktop.png') });
    if (moment) await page.click('.moment-done');
    const seen = await waitFor(async () => (await db.collection('users').doc(uid).get()).get('passportSeenAt'));
    check('showing it marks the badges seen (server clock)', !!seen);
    await page.reload({ waitUntil: 'load' });
    await sleep(6000);
    check('it does not show again', !(await page.$('app-badge-moment .moment')));

    // 4. The booklet opens with the welcome.
    await page.goto(`${BASE}/passport`, { waitUntil: 'load', timeout: 90000 });
    const welcome = await page.waitForSelector('.welcome', { timeout: 30000 }).then(() => true, () => false);
    check('the issued Passport shows the welcome once', welcome);
    await page.screenshot({ path: path.join(OUT, 'passport-welcome-desktop.png') });
    // The closed book has its glance: stamps earned, and the latest or next stamp.
    const glance = await page.$$eval('aside.glance', (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.innerText.replace(/\s+/g, ' ').trim())[0] || '');
    check('the closed book shows the glance with the stamps earned', /\d+ of \d+ stamps/.test(glance) && /(Latest|Next) stamp/.test(glance), glance.slice(0, 70));
    if (welcome) await page.click('.welcome-open');
    await sleep(1500);
    const earnedOnPage = await page.$$eval('.face:not([inert]) .stamp.earned', (els) => els.length);
    check('opening it shows earned stamps on the first milestone page', earnedOnPage > 0, `${earnedOnPage} inked`);
    const inertFaces = await page.$$eval('.face[inert]', (els) => els.length);
    check('turned and hidden pages are inert for screen readers', inertFaces > 0, `${inertFaces} inert faces`);
    await page.screenshot({ path: path.join(OUT, 'passport-earthrise-desktop.png') });

    // 4b. Holding a page: a short drag falls back, a long one turns the page.
    const where = () => page.$eval('.where', (e) => e.textContent.trim());
    const dragRightPage = async (fraction) => {
      const b = await (await page.$('.stage')).boundingBox();
      const x = b.x + b.width * 0.85, y = b.y + b.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      const steps = 20;
      for (let i = 1; i <= steps; i++) { await page.mouse.move(x - (b.width / 2) * fraction * (i / steps), y); await sleep(30); }
      await sleep(200); // a hold, not a flick
      await page.mouse.up();
      await sleep(1300);
    };
    const startAt = await where();
    await dragRightPage(0.2);
    check('a page let go early falls back', (await where()) === startAt, startAt);
    await dragRightPage(0.75);
    const turnedTo = await where();
    check('a page dragged past halfway turns', turnedTo !== startAt, turnedTo);
    check('the release does not open a stamp', !(await page.$('.stamp-detail')));
    await page.keyboard.press('ArrowLeft');
    await sleep(1300);

    // 4a. "Share" under an earned stamp: on a computer the card is saved (and the caption copied).
    // Catch the image where the page makes it (URL.createObjectURL) and the file name at the save link,
    // reading the blob directly (the site's CSP rightly forbids fetching blob: URLs).
    await page.evaluate(() => {
      window.__saved = null;
      let lastBlob = null;
      const create = URL.createObjectURL;
      URL.createObjectURL = function (blob) { lastBlob = blob; return create.call(URL, blob); };
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download && lastBlob) {
          const name = this.download;
          const fr = new FileReader();
          fr.onload = () => { window.__saved = { name, url: fr.result }; };
          fr.readAsDataURL(lastBlob);
          return; // don't trigger a real download in the test browser
        }
        return click.call(this);
      };
    });
    // Tap an earned stamp: its details say why it was earned, and offer Share.
    const stampBtn = await page.$('.face:not([inert]) .stamp.earned .stamp-hit');
    if (stampBtn) await stampBtn.click();
    const sheet = await page.waitForSelector('#stamp-detail', { timeout: 10000 }).then(() => true, () => false);
    const why = sheet ? await page.$eval('#stamp-detail .detail-why', (el) => el.textContent.trim()) : '';
    check('tapping an earned stamp shows why it was earned', sheet && /^Why: You /.test(why), why);
    await sleep(1500); // the stamp lands (its thunk) before the screenshot
    const stampSize = await page.$eval('#stamp-detail app-passport-stamp svg', (el) => { const r = el.getBoundingClientRect(); return Math.round(r.width); }).catch(() => 0);
    check('the stamp shows in the details, full size', stampSize >= 140, `${stampSize}px wide`);
    await page.screenshot({ path: path.join(OUT, 'passport-stamp-detail.png') });
    const shareBtn = await page.$('#stamp-detail .detail-primary');
    if (shareBtn) await shareBtn.click();
    const saved = await page.waitForFunction(() => window.__saved, { timeout: 30000 }).then((h) => h.jsonValue()).catch(() => null);
    if (saved) fs.writeFileSync(path.join(OUT, saved.name), Buffer.from(saved.url.split(',')[1], 'base64'));
    await page.keyboard.press('Escape');
    check('Escape closes the details', !(await page.waitForSelector('#stamp-detail', { hidden: true, timeout: 5000 }).then(() => false, () => true)));
    check('"Share" under an earned stamp makes and saves the badge card', !!shareBtn && !!saved && saved.name === 'wiof-earthrise.png' && saved.url.startsWith('data:image/png'), saved ? `${saved.name}, ${Math.round(saved.url.length * 0.75 / 1024)} KB` : (shareBtn ? 'no file' : 'no Share button'));
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.stage', { timeout: 30000 });
    check('the welcome does not show a second time', !(await page.$('.welcome')));

    const phone = await newPage(browser, { width: 390, height: 844, isMobile: true, hasTouch: true }, errors);
    await signIn(phone, email, password);
    await phone.goto(`${BASE}/passport`, { waitUntil: 'load', timeout: 90000 });
    await phone.waitForSelector('.stage', { timeout: 30000 });
    await sleep(1200);
    await phone.screenshot({ path: path.join(OUT, 'passport-phone.png') });
    check('the booklet renders on a phone', !!(await phone.$('.stage.is-single')));

    // 4b. A later badge: its own moment, and "See it in my Passport" opens the booklet on it.
    await db.collection('user_metrics').doc(uid).set({ pollsVoted: 1 }, { merge: true });
    await waitFor(async () => (await stampsOf()).find((s) => s.stampId === 'your-voice'));
    await page.goto(`${BASE}/home`, { waitUntil: 'load', timeout: 90000 });
    const later = await page.waitForSelector('app-badge-moment .moment', { timeout: 30000 }).then(() => true, () => false);
    const laterTitle = later ? await page.$eval('#badge-moment-title', (el) => el.textContent.trim()) : '';
    check('a badge earned later gets its own moment', later && /Your Voice/i.test(laterTitle), laterTitle);
    if (later) await page.click('.moment-primary');
    const opened = await page.waitForFunction(() => location.pathname === '/passport' && location.search.includes('stamp=your-voice'), { timeout: 20000 }).then(() => true, () => false);
    await page.waitForSelector('.stage', { timeout: 30000 }).catch(() => {});
    await sleep(2000);
    const onVisas = await page.$$eval('.face:not([inert]) .visas', (els) => els.length).catch(() => 0);
    check('"See it in my Passport" opens the booklet on that stamp\'s page', opened && onVisas > 0);

    // 5. A member can't write a stamp (Firestore REST with the member's own token, as a browser would).
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/wiof-staging/databases/(default)/documents/passport_stamps?documentId=${uid}_snowflake`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ fields: { userId: { stringValue: uid }, stampId: { stringValue: 'snowflake' } } })
    });
    check('a member cannot write a stamp for themselves', res.status === 403, `HTTP ${res.status}`);

    // 6. Resets.
    const token2 = await idTokenFor(email, password);
    await callable('resetEngagementData', token2, { includeActions: false });
    await sleep(4000);
    check('Delete my data keeps the stamps by default', (await stampsOf()).length >= stamps.length);
    const cleared = await callable('resetEngagementData', token2, { includeActions: false, includePassport: true });
    await sleep(4000);
    const after = await stampsOf();
    check('with "Also clear my Planet Passport" the stamps and holder record are removed', after.length === 0 && !(await db.collection('passport_holders').doc(uid).get()).exists, `deleted ${cleared.deletedStampCount}, left ${after.length}`);

    const unexpected = errors.filter((e) => !/favicon|ERR_BLOCKED|Access denied|permission|Failed to load resource/i.test(e));
    check('no unexpected console errors', unexpected.length === 0, unexpected.slice(0, 3).join(' | '));
  } catch (error) {
    check('ran to the end', false, error.message);
  } finally {
    await browser.close();
    await cleanup(uid);
    console.log(`\nTemporary account ${email} and its data removed.`);
    console.log(`\n${pass} passed, ${fail} failed. Screenshots in ${OUT}`);
    process.exit(fail ? 1 : 0);
  }
})();
