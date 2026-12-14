#!/usr/bin/env node
/**
 * Environment Calendar: days that move each year (9.12.0)
 * =======================================================
 *
 * Some calendar days are "the third Saturday of February" (World Pangolin
 * Day), not a fixed date, so the date stored in Envcal goes wrong every year.
 * This script gives those occasions a `moves` rule ({ weekday, nth }); the
 * app then works out each year's date. The rules are not repeated here: each
 * occasion points at a day in scripts/data/buddy-days.json, where the rule
 * and its sources were checked (docs/SPECIES_PROPOSAL.md §12).
 *
 * Only `moves` changes. `day` stays as the fallback.
 * Occasions are found by their exact name; a name that is missing is reported.
 *
 * DRY RUN BY DEFAULT. --apply writes.
 *
 * Usage:
 *   node scripts/set-moving-occasions.js --project staging
 *   node scripts/set-moving-occasions.js --project staging --apply
 *
 * Keys: scripts/service-account.json (staging), scripts/service-account.prod.json (prod).
 */

const path = require('path');
const { createRequire } = require('module');

const functionsRequire = createRequire(path.resolve(__dirname, '../functions/package.json'));
const { initializeApp, cert } = functionsRequire('firebase-admin/app');
const { getFirestore } = functionsRequire('firebase-admin/firestore');
const { buddyDayDate } = require('../functions/buddy-days');

const PROJECTS = {
  staging: { key: 'service-account.json' },
  prod: { key: 'service-account.prod.json' }
};

/** Envcal occasion name (as stored) -> the buddy day that holds its rule. */
const MOVING = [
  { occasion: 'World Pangolin Day', buddyDay: 'world-pangolin-day' },
  { occasion: 'Manatee Appreciation Day', buddyDay: 'manatee-appreciation-day' },
  { occasion: 'World Otter Day', buddyDay: 'world-otter-day' },
  { occasion: 'Vulture Awareness Day', buddyDay: 'international-vulture-awareness-day' },
  { occasion: 'International Red Panda Bear', buddyDay: 'international-red-panda-day' },
  { occasion: 'International Lemur Day', buddyDay: 'world-lemur-day' },
  { occasion: 'World Numbat Day', buddyDay: 'world-numbat-day' }
];

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectName = args.includes('--project') ? args[args.indexOf('--project') + 1] : null;
const project = PROJECTS[projectName];
if (!project) {
  console.error('Usage: node scripts/set-moving-occasions.js --project staging|prod [--apply]');
  process.exit(1);
}

const days = new Map(require('./data/buddy-days.json').days.map((d) => [d.id, d]));

(async () => {
  initializeApp({ credential: cert(require(path.join(__dirname, project.key))) });
  const db = getFirestore();
  const snap = await db.collection('Envcal').get();
  const year = new Date().getFullYear();
  const writes = [];

  for (const m of MOVING) {
    const day = days.get(m.buddyDay);
    if (!day || !Number.isInteger(day.when.weekday)) throw new Error(`No moving rule for ${m.buddyDay}`);
    const docs = snap.docs.filter((d) => (d.data().occasion || '').trim() === m.occasion);
    if (!docs.length) {
      console.log(`  not found: "${m.occasion}"`);
      continue;
    }
    const moves = { weekday: day.when.weekday, nth: day.when.nth };
    for (const doc of docs) {
      const o = doc.data();
      if (Number(o.month) + 1 !== day.when.month) throw new Error(`"${m.occasion}" is in month ${Number(o.month) + 1}, its rule in ${day.when.month}`);
      const same = o.moves && o.moves.weekday === moves.weekday && o.moves.nth === moves.nth;
      const dates = [year, year + 1].map((y) => buddyDayDate(day.when, y)).join(', ');
      console.log(`  ${same ? 'already set' : 'to set'}: "${m.occasion}" (${doc.id}), stored day ${o.day}; falls on ${dates}`);
      if (!same) writes.push({ ref: doc.ref, moves });
    }
  }

  console.log(`\n${writes.length} to write on ${projectName}.`);
  if (!apply) {
    console.log('Dry run: nothing written. Add --apply to write.');
    return;
  }
  for (const w of writes) await w.ref.update({ moves: w.moves });
  console.log(`Applied: ${writes.length} written.`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
