/**
 * Storage CORS for the site's own pages
 * =====================================
 * The WIOF Buddy share card (src/app/util/buddy-share-image.ts) draws the
 * buddy's photo from Firebase Storage onto a canvas on the member's device.
 * A browser only lets a page save such a canvas when Storage answers with a
 * CORS header for that page's address. This sets a read-only (GET/HEAD) rule
 * for the site's own addresses; nothing else about the bucket changes.
 *
 * Dry run by default: shows the current and the new rule.
 *   node scripts/set-storage-cors.js --project staging
 *   node scripts/set-storage-cors.js --project staging --apply
 */
const path = require('path');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = {
  staging: {
    key: 'service-account.json',
    bucket: 'wiof-staging.appspot.com',
    origins: ['https://wiof-staging.web.app', 'https://wiof-staging.firebaseapp.com', 'http://localhost:4200', 'http://localhost:8100']
  },
  prod: {
    key: 'service-account.prod.json',
    bucket: 'wiof-production.appspot.com',
    origins: ['https://worldisonefamily.com', 'https://www.worldisonefamily.com', 'https://wiof-production.web.app', 'https://wiof-production.firebaseapp.com']
  }
};

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectName = args.includes('--project') ? args[args.indexOf('--project') + 1] : null;
const project = PROJECTS[projectName];
if (!project) {
  console.error('Usage: node scripts/set-storage-cors.js --project staging|prod [--apply]');
  process.exit(1);
}

(async () => {
  admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, project.key))), storageBucket: project.bucket });
  const bucket = admin.storage().bucket();
  const [meta] = await bucket.getMetadata();
  const current = meta.cors || [];
  const rule = { origin: project.origins, method: ['GET', 'HEAD'], responseHeader: ['Content-Type'], maxAgeSeconds: 3600 };
  // Keep any other rules; replace only one with exactly these methods.
  const others = current.filter((r) => JSON.stringify((r.method || []).slice().sort()) !== JSON.stringify(['GET', 'HEAD']));
  const next = [...others, rule];
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName} (${project.bucket})`);
  console.log('Current CORS:', JSON.stringify(current));
  console.log('New CORS:    ', JSON.stringify(next));
  if (!apply) {
    console.log('Dry run only: add --apply to set it.');
    return;
  }
  await bucket.setCorsConfiguration(next);
  console.log('Done.');
})().catch((e) => { console.error(e); process.exit(1); });
