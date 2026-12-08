/**
 * Count newsletter subscribers (read-only)
 * ========================================
 * Prints totals only: never names or email addresses.
 *
 *   node scripts/count-subscribers.js --project staging
 *   node scripts/count-subscribers.js --project prod
 *
 * Used to choose the email service (docs/growth/EMAIL_PLAN.md): a free daily cap
 * has to fit one weekly send.
 */
const path = require('path');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const KEYS = { staging: 'service-account.json', prod: 'service-account.prod.json' };
const project = process.argv[process.argv.indexOf('--project') + 1];
if (!KEYS[project] || process.argv.indexOf('--project') === -1) {
  console.error('Usage: node scripts/count-subscribers.js --project staging|prod');
  process.exit(1);
}
admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, KEYS[project]))) });

(async () => {
  const snap = await admin.firestore().collection('Subscriptions').get();
  const emails = new Set();
  const byYear = {};
  snap.forEach((d) => {
    const x = d.data();
    const email = String(x.email || x.emailId || '').trim().toLowerCase();
    if (email) emails.add(email);
    const t = x.datetime || x.subscribedAt || x.date || x.createdAt;
    const ms = t && typeof t.toMillis === 'function' ? t.toMillis() : typeof t === 'number' ? t : Date.parse(t);
    const year = isNaN(ms) ? 'unknown' : new Date(ms).getFullYear();
    byYear[year] = (byYear[year] || 0) + 1;
  });
  console.log(`${project}: ${snap.size} subscription rows, ${emails.size} distinct email addresses`);
  console.log('Rows by sign-up year:', Object.entries(byYear).sort().map(([y, n]) => `${y}: ${n}`).join(', '));
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
