/**
 * Publish a new poll (the site shows one poll at a time)
 * ======================================================
 * Reads scripts/data/poll-<date>.json and does what Admin → Polls → Publish does:
 * every poll that is published now becomes inactive (publishEndDate = now), then the
 * new poll is written with a fixed id and published (publishStartDate = now).
 * Re-running it updates the same poll and keeps its original start date.
 *
 * Dry run by default; nothing is written without --apply.
 *   node scripts/add-poll.js --project staging scripts/data/poll-2026-12-08.json
 *   node scripts/add-poll.js --project staging scripts/data/poll-2026-12-08.json --apply
 *
 * File: { "poll": { id, question, options: [2-8 strings], correctAnswer?: "option1".., verifiedBy: [...] } }
 * correctAnswer is optional (leave it out for an opinion poll); it is revealed after voting.
 * verifiedBy is a record of the checks and is not written to Firestore.
 */
const path = require('path');
const fs = require('fs');
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));

const PROJECTS = { staging: 'service-account.json', prod: 'service-account.prod.json' };
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const projectName = args[args.indexOf('--project') + 1];
const file = args.find((a, i) => a.endsWith('.json') && args[i - 1] !== '--project');
if (!PROJECTS[projectName] || args.indexOf('--project') === -1 || !file) {
  console.error('Usage: node scripts/add-poll.js --project staging|prod <poll.json> [--apply]');
  process.exit(1);
}
const { poll } = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));

const problems = [];
if (!poll || !/^poll-[a-z0-9-]{3,80}$/.test(poll.id || '')) problems.push('id must look like poll-<date>-<words>');
if (!poll?.question || poll.question.trim().length < 10 || poll.question.length > 600) problems.push('question must be 10-600 characters');
if (!Array.isArray(poll?.options) || poll.options.length < 2 || poll.options.length > 8) problems.push('options must be 2-8 answers');
else if (poll.options.some((o) => typeof o !== 'string' || !o.trim() || o.length > 120)) problems.push('each option must be 1-120 characters');
else if (new Set(poll.options.map((o) => o.trim().toLowerCase())).size !== poll.options.length) problems.push('options must be different');
if (poll?.correctAnswer) {
  const m = /^option(\d+)$/.exec(poll.correctAnswer);
  if (!m || +m[1] < 1 || +m[1] > (poll.options || []).length) problems.push('correctAnswer must be option1..optionN');
}
if (!Array.isArray(poll?.verifiedBy) || !poll.verifiedBy.length) problems.push('verifiedBy must list what the poll was checked against');
if (problems.length) {
  console.error('Not valid:\n  ' + problems.join('\n  '));
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, PROJECTS[projectName]))) });
const db = admin.firestore();

(async () => {
  const col = db.collection('Poll');
  const live = (await col.where('status', '==', 'published').get()).docs.filter((d) => d.id !== poll.id);
  const old = await col.doc(poll.id).get();
  console.log(`${apply ? 'APPLY' : 'DRY RUN'} on ${projectName}`);
  for (const d of live) console.log(`  end      ${d.id}: ${String(d.data().question).trim().slice(0, 90)}...`);
  console.log(`  ${old.exists ? 'update' : 'publish'}  ${poll.id}: ${poll.question}`);
  poll.options.forEach((o, i) => console.log(`             ${'option' + (i + 1) === poll.correctAnswer ? '*' : ' '} ${o}`));
  if (!apply) {
    console.log('Dry run only: add --apply to write.');
    return;
  }
  const now = Date.now();
  const batch = db.batch();
  for (const d of live) batch.update(d.ref, { status: 'inactive', publishEndDate: now });
  batch.set(col.doc(poll.id), {
    pollId: poll.id,
    question: poll.question.trim(),
    options: poll.options.map((o) => o.trim()),
    correctAnswer: poll.correctAnswer || '',
    status: 'published',
    publishStartDate: old.exists ? old.data().publishStartDate || now : now,
    publishEndDate: null,
    submitDate: old.exists ? old.data().submitDate || now : now,
    updatedBy: 'scripts/add-poll.js'
  });
  await batch.commit();
  console.log(`Done: ${live.length} poll(s) ended, ${poll.id} is live.`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
