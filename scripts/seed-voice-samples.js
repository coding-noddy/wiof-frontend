/**
 * STAGING ONLY: sample WIOF Voice items for testing (9.1.0)
 * ==========================================================
 *
 * Writes four published samples to `voice_items`: two posts (one with a
 * source, one without), a petition that links out and a petition by email.
 * Every title starts with "Sample:", and the petition links and addresses
 * point at example.org, so nothing here sends anyone to a real campaign.
 *
 * Fixed doc IDs (voice-sample-*), so re-running overwrites them. Refuses to
 * run unless scripts/service-account.json is the staging project.
 *
 * Uses the Firebase Admin SDK, which bypasses firestore.rules (see
 * seed-take-action-samples.js for the service account setup).
 *
 * Usage:
 *   node scripts/seed-voice-samples.js            # write or refresh the samples
 *   node scripts/seed-voice-samples.js --delete   # remove them (and their likes)
 */

const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const path = require('path');
const fs = require('fs');

const keyPath = path.resolve(__dirname, 'service-account.json');
if (!fs.existsSync(keyPath)) {
  console.error('ERROR: scripts/service-account.json not found (the staging key).');
  process.exit(1);
}
const serviceAccount = require(keyPath);
if (serviceAccount.project_id !== 'wiof-staging') {
  console.error(`ERROR: this script only writes to wiof-staging, not ${serviceAccount.project_id}.`);
  process.exit(1);
}

initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const daysFromNow = (days) => {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
};
const daysAgo = (days) => new Date(Date.now() - days * 86400000);

const blank = {
  body: '', element: '', imageName: '', imageUrl: '', sourceName: '', sourceUrl: '',
  organiser: '', actionKind: '', actionUrl: '', emailTo: '', emailSubject: '', emailBody: '', closesOn: ''
};

const SAMPLES = {
  'voice-sample-post-mangroves': {
    ...blank,
    type: 'post',
    title: 'Sample: Mangroves are coming back along the coast',
    summary: 'Local groups have replanted mangroves along a stretch of coastline, and fish catches nearby are recovering. A sample post for testing Voice.',
    body: 'Mangroves protect coasts from storm surges, store carbon and shelter young fish.\n\nThis is sample text for testing: it checks that line breaks are kept and that a longer note reads well on a phone.',
    element: 'water',
    sourceName: 'Example News',
    sourceUrl: 'https://example.org/news/mangroves',
    publishedAt: daysAgo(1)
  },
  'voice-sample-post-myth': {
    ...blank,
    type: 'post',
    title: 'Sample: Myth — "Recycling alone will fix plastic waste"',
    summary: 'Recycling helps, but using less plastic in the first place matters more. A sample post without a source or element, for testing.',
    publishedAt: daysAgo(3)
  },
  'voice-sample-petition-link': {
    ...blank,
    type: 'petition',
    title: 'Sample: Protect the city\'s last urban forest',
    summary: 'A sample petition that links out to another site. The button should read "Sign on example.org".',
    element: 'earth',
    organiser: 'Example Forest Trust',
    actionKind: 'link',
    actionUrl: 'https://example.org/petitions/urban-forest',
    closesOn: daysFromNow(30),
    sourceName: 'Example Forest Trust',
    sourceUrl: 'https://example.org/forest',
    publishedAt: daysAgo(2)
  },
  'voice-sample-petition-email': {
    ...blank,
    type: 'petition',
    title: 'Sample: Ask the city to publish live air-quality data',
    summary: 'A sample email petition. "Write the email" should open your email app with the address, subject and text filled in.',
    element: 'air',
    organiser: 'Example Clean Air Group',
    actionKind: 'email',
    emailTo: 'air-quality@example.org',
    emailSubject: 'Please publish live air-quality data',
    emailBody: 'Dear Commissioner,\n\nI am writing to ask the city to publish live air-quality readings from every monitoring station.\n\nThank you,\n[Your name]',
    closesOn: daysFromNow(14),
    publishedAt: daysAgo(4)
  }
};

async function main() {
  console.log('Target project: wiof-staging\n');
  if (process.argv.includes('--delete')) {
    for (const id of Object.keys(SAMPLES)) {
      await db.collection('voice_items').doc(id).delete();
      console.log(`  deleted ${id} (its likes go with it: onVoiceItemDeleted)`);
    }
    return;
  }
  for (const [id, sample] of Object.entries(SAMPLES)) {
    await db.collection('voice_items').doc(id).set({
      ...sample,
      published: true,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: 'seed-voice-samples.js'
    });
    console.log(`  wrote ${id}: ${sample.title}`);
  }
  console.log('\nOpen https://wiof-staging.web.app/voice to see them.');
}

main().then(() => process.exit(0), (error) => {
  console.error(error);
  process.exit(1);
});
