/**
 * Email (docs/EMAIL.md): the emails WIOF sends, and the sender.
 * =============================================================
 *
 * Which emails go, and through which service, are admin settings
 * (email-settings.js; Admin → Site Settings → Emails). The service is
 * pluggable (mail-providers/): any SMTP service today, such as Gmail with an
 * app password; its password is the MAIL_PASSWORD secret.
 *
 * The emails (user's decisions, 2026-12-18):
 * - signup: a welcome when someone first signs in;
 * - newsletter: a welcome when someone subscribes (with an unsubscribe
 *   link), and a short confirmation when they unsubscribe;
 * - certificate: "your certificate is ready", with its link.
 *
 * The templates are plain functions, so the tests check them without
 * sending anything.
 */

const crypto = require('crypto');
const { createProvider } = require('./mail-providers');

/** WIOF's contact address, for mailto: links. */
const CONTACT = 'worldisonefamily1@gmail.com';

/** Where links in emails point: the site the function runs for. */
function siteUrl(project = process.env.GCLOUD_PROJECT) {
  return project === 'wiof-staging' ? 'https://wiof-staging.web.app' : 'https://worldisonefamily.com';
}

const escapeHtml = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** "31 October 2026" from 'YYYY-MM-DD'. */
function longDate(ymd) {
  const [y, m, d] = String(ymd || '').split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/**
 * The shared look: ivory page, a white card, teal button, small grey footer.
 * Inline styles only, which is what email programs understand.
 */
function layout({ heading, paragraphs, button, footer, before = '' }) {
  const p = (html) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#2b2420;">${html}</p>`;
  const buttonHtml = button
    ? `<p style="margin:22px 0;"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:12px 22px;background:#1a7a7f;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:bold;font-size:15px;">${escapeHtml(button.label)}</a></p>`
    : '';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(heading)}</title></head>
<body style="margin:0;padding:0;background:#fffcf6;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fffcf6;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #efe6d8;border-radius:12px;">
<tr><td style="padding:28px 28px 8px;">
<h1 style="margin:0 0 18px;font-family:Georgia,serif;font-size:22px;color:#1a7a7f;">${escapeHtml(heading)}</h1>
${paragraphs.slice(0, 1).map(p).join('\n')}
${before}
${paragraphs.slice(1).map(p).join('\n')}
${buttonHtml}
</td></tr>
<tr><td style="padding:0 28px 24px;font-size:12px;line-height:1.5;color:#6b645f;">${footer}</td></tr>
</table></td></tr></table>
</body></html>`;
}

/**
 * "Your certificate is ready". cert: the certificate record (name, workshop,
 * kind, issuer, ID); site: the site's address.
 */
function certificateEmail(cert, site = siteUrl()) {
  const issuer = String(cert.issuer || 'World Is One Family');
  const name = String(cert.recipientName || '').trim();
  const title = String(cert.programTitle || '').trim();
  const heading = cert.kind === 'completion' ? 'Certificate of Completion' : 'Certificate of Participation';
  const url = `${site}/certificate/${cert.certId}`;
  const when = longDate(cert.programDate);
  const what = `the ${issuer} ${cert.programType || 'workshop'} "${title}"${when ? ` on ${when}` : ''}`;
  const subject = `Your certificate: ${title}`;
  const text = [
    `Dear ${name},`,
    '',
    `Thank you for taking part in ${what}. Your ${heading} is ready:`,
    url,
    '',
    'You can download it as a PDF, add it to LinkedIn or share the link. Anyone can check that it is genuine on that page.',
    `Certificate ID: ${cert.certId}`,
    '',
    `To see all your certificates, sign in with this email (Google sign-in) at ${site}/my-certificates`,
    '',
    'Warm regards,',
    issuer,
    '',
    `You're receiving this because you took part in a ${issuer} ${cert.programType || 'workshop'}. Certificates are hosted by World Is One Family (${site}).`
  ].join('\n');
  const html = layout({
    heading: `Your ${heading}`,
    paragraphs: [
      `Dear ${escapeHtml(name)},`,
      `Thank you for taking part in ${escapeHtml(what)}. Your ${escapeHtml(heading)} is ready.`,
      'You can download it as a PDF, add it to LinkedIn or share the link. Anyone can check that it is genuine on its page.',
      `Certificate ID: <strong>${escapeHtml(cert.certId)}</strong>`
    ],
    button: { label: 'View your certificate', url },
    footer: `To see all your certificates, sign in with this email (Google sign-in) at <a href="${escapeHtml(site)}/my-certificates" style="color:#1a7a7f;">${escapeHtml(site.replace(/^https:\/\//, ''))}/my-certificates</a>.<br><br>Warm regards,<br>${escapeHtml(issuer)}<br><br>You're receiving this because you took part in a ${escapeHtml(issuer)} ${escapeHtml(cert.programType || 'workshop')}. Certificates are hosted by World Is One Family.`
  });
  return { fromName: issuer, subject, text, html };
}

/** Newsletter: "Welcome to World Is One Family", with the unsubscribe link. */
function welcomeEmail({ firstName, unsubscribeUrl, contact = CONTACT }, site = siteUrl()) {
  const name = String(firstName || '').trim() || 'there';
  const subject = 'Welcome to World Is One Family';
  const text = [
    `Hi ${name},`,
    '',
    "Thank you for subscribing to World Is One Family. We'll write now and then with new stories, days worth marking and simple things we can all do for the planet: never more than once a week.",
    '',
    `Explore the site: ${site}`,
    '',
    'With warm wishes,',
    'World Is One Family',
    '',
    `Didn't mean to subscribe? Unsubscribe here: ${unsubscribeUrl}`
  ].join('\n');
  const html = layout({
    heading: 'Welcome to World Is One Family',
    paragraphs: [
      `Hi ${escapeHtml(name)},`,
      "Thank you for subscribing. We'll write now and then with new stories, days worth marking and simple things we can all do for the planet: never more than once a week."
    ],
    button: { label: 'Explore World Is One Family', url: site },
    footer: `With warm wishes,<br>World Is One Family<br><br>Didn't mean to subscribe? <a href="${escapeHtml(unsubscribeUrl)}" style="color:#1a7a7f;">Unsubscribe</a>.`
  });
  return {
    fromName: 'World Is One Family',
    subject,
    text,
    html,
    headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>, <mailto:${contact}?subject=Unsubscribe>` }
  };
}

/** Newsletter: the confirmation after unsubscribing. */
function unsubscribedEmail({ firstName }, site = siteUrl()) {
  const name = String(firstName || '').trim() || 'there';
  const text = [
    `Hi ${name},`,
    '',
    "You're unsubscribed from World Is One Family newsletter emails, and we won't send you any more.",
    `If you change your mind, you can subscribe again at the bottom of any page on ${site}`,
    '',
    'World Is One Family'
  ].join('\n');
  return {
    fromName: 'World Is One Family',
    subject: "You're unsubscribed",
    text,
    html: layout({
      heading: "You're unsubscribed",
      paragraphs: [
        `Hi ${escapeHtml(name)},`,
        "You're unsubscribed from World Is One Family newsletter emails, and we won't send you any more.",
        `If you change your mind, you can subscribe again at the bottom of any page on <a href="${escapeHtml(site)}" style="color:#1a7a7f;">${escapeHtml(site.replace(/^https:\/\//, ''))}</a>.`
      ],
      footer: 'World Is One Family'
    })
  };
}

/**
 * Sign up: a welcome when someone first signs in. A one-off, not marketing.
 * With their WIOF Buddy when they have one (user's request, 2026-12-18):
 * buddy = the buddy_species record (commonName, scientificName, region,
 * iucn, photo, slug). The photo is the JPEG one (og), which every email
 * program shows, with its required credit.
 */
function signupEmail({ name, buddy = null }, site = siteUrl()) {
  const first = String(name || '').trim().split(/\s+/)[0] || 'there';
  const link = (path, label) => `<a href="${escapeHtml(site + path)}" style="color:#1a7a7f;font-weight:bold;">${label}</a>`;
  const b = buddy && buddy.slug && buddy.commonName ? buddy : null;
  const buddyUrl = b ? `${site}/buddy/${b.slug}` : '';
  const facts = b ? [b.region, b.iucn && b.iucn.label].filter(Boolean).join(' · ') : '';
  const credit = b && b.photo && b.photo.author
    ? `Photo: ${b.photo.author}${b.photo.licence ? `, ${b.photo.licence}` : ''}`
    : '';

  const text = [
    `Hi ${first},`,
    '',
    "Welcome to World Is One Family. We're glad you're here.",
    ...(b ? [
      '',
      `Meet your WIOF Buddy: the ${b.commonName} (${b.scientificName})${facts ? `, ${facts}` : ''}.`,
      'It is yours alone on WIOF: no one else has the same one.',
      `See your buddy: ${buddyUrl}`
    ] : []),
    '',
    'A few places to start:',
    `- Take Action: simple things to do for the planet, and mark them done: ${site}/take-action`,
    `- My Journey: what you've read and done so far: ${site}/my-journey`,
    `- Planet Passport: stamps for what you learn and do: ${site}/passport`,
    '',
    'With warm wishes,',
    'World Is One Family',
    '',
    ...(credit ? [credit, ''] : []),
    "You're receiving this one-time email because you signed in to World Is One Family for the first time."
  ].join('\n');

  const buddyHtml = b ? `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px;border:1px solid #efe6d8;border-radius:12px;background:#fffcf6;">
<tr><td style="padding:16px;">
<p style="margin:0 0 10px;font-size:13px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:#1a7a7f;">Meet your WIOF Buddy</p>
${b.photo && b.photo.og ? `<a href="${escapeHtml(buddyUrl)}"><img src="${escapeHtml(b.photo.og)}" width="100%" alt="${escapeHtml(b.commonName)}" style="display:block;width:100%;max-width:500px;height:auto;border-radius:8px;border:0;"></a>` : ''}
<p style="margin:12px 0 2px;font-family:Georgia,serif;font-size:20px;font-weight:bold;color:#2b2420;">${escapeHtml(b.commonName)}</p>
<p style="margin:0 0 8px;font-size:14px;font-style:italic;color:#6b645f;">${escapeHtml(b.scientificName || '')}${facts ? ` · <span style="font-style:normal;">${escapeHtml(facts)}</span>` : ''}</p>
<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#2b2420;">It is yours alone on WIOF: no one else has the same one.</p>
<a href="${escapeHtml(buddyUrl)}" style="color:#1a7a7f;font-weight:bold;font-size:15px;">See your buddy →</a>
${credit ? `<p style="margin:10px 0 0;font-size:11px;color:#8a837d;">${escapeHtml(credit)}</p>` : ''}
</td></tr></table>` : '';

  return {
    fromName: 'World Is One Family',
    subject: b ? `Welcome to World Is One Family, and meet your ${b.commonName}` : 'Welcome to World Is One Family',
    text,
    html: layout({
      heading: `Welcome, ${first}`,
      paragraphs: [
        "We're glad you're here.",
        'A few places to start:',
        `${link('/take-action', 'Take Action')}: simple things to do for the planet, and mark them done.`,
        `${link('/my-journey', 'My Journey')}: what you've read and done so far.`,
        `${link('/passport', 'Planet Passport')}: stamps for what you learn and do.`
      ],
      before: buddyHtml,
      button: { label: 'Open World Is One Family', url: site },
      footer: "With warm wishes,<br>World Is One Family<br><br>You're receiving this one-time email because you signed in to World Is One Family for the first time."
    })
  };
}

/** A random token for a subscriber's unsubscribe link (stored on their Subscriptions doc). */
const newUnsubscribeToken = () => crypto.randomBytes(18).toString('base64url');

/** Compares tokens in constant time. */
function tokensMatch(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

function unsubscribeUrl(subscriberId, token, site = siteUrl()) {
  return `${site}/unsubscribe?s=${encodeURIComponent(subscriberId)}&t=${encodeURIComponent(token)}`;
}

/**
 * A sender for the current settings (email-settings.js):
 * send({ to, fromName, subject, text, html, headers }). From the settings'
 * from address under fromName; replies to its reply-to address. On staging
 * the subject starts with [STAGING]. provider is injected in tests.
 */
function makeMailer({ settings, password, provider, project = process.env.GCLOUD_PROJECT }) {
  let p = provider;
  return async (mail) => {
    if (!p) p = createProvider(settings, password);
    const subject = project === 'wiof-staging' ? `[STAGING] ${mail.subject}` : mail.subject;
    await p.send({
      from: { name: mail.fromName || 'World Is One Family', address: settings.fromAddress },
      replyTo: settings.replyTo || settings.fromAddress,
      to: mail.to,
      subject,
      text: mail.text,
      html: mail.html,
      headers: mail.headers || {}
    });
  };
}

module.exports = {
  CONTACT,
  certificateEmail,
  escapeHtml,
  longDate,
  makeMailer,
  newUnsubscribeToken,
  signupEmail,
  siteUrl,
  tokensMatch,
  unsubscribeUrl,
  unsubscribedEmail,
  welcomeEmail
};
