/**
 * Email (docs/EMAIL.md): the few emails WIOF sends, and how they're sent.
 * ======================================================================
 *
 * Sent from WIOF's Gmail account through Gmail's own mail server, with an
 * app password kept in Secret Manager (MAIL_APP_PASSWORD), so nothing is
 * stored in the code. Gmail allows about 500 emails a day: enough for
 * certificates and welcome emails, not for a large newsletter (that needs a
 * service such as Brevo; see docs/WEEKLY_EMAIL_PLAN.md).
 *
 * Two emails for now (user's decision, 2026-12-18):
 * - a certificate: "your certificate is ready", with its link, when an
 *   admin issues it with "Email each person" ticked, or presses Resend;
 * - a welcome, when someone subscribes to the newsletter, with a link to
 *   unsubscribe.
 *
 * The templates are plain functions, so the tests check them without
 * sending anything.
 */

const crypto = require('crypto');

const MAIL_FROM = 'worldisonefamily1@gmail.com';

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
function layout({ heading, paragraphs, button, footer }) {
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
${paragraphs.map(p).join('\n')}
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

/** "Welcome to World Is One Family", with the unsubscribe link. */
function welcomeEmail({ firstName, unsubscribeUrl }, site = siteUrl()) {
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
    headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>, <mailto:${MAIL_FROM}?subject=Unsubscribe>` }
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
 * A sender: send({ to, fromName, subject, text, html, headers }). On staging
 * the subject starts with [STAGING]. transport is nodemailer's (injected in
 * tests).
 */
function makeMailer({ password, transport, project = process.env.GCLOUD_PROJECT }) {
  let t = transport;
  return async (mail) => {
    if (!t) {
      if (!password) throw new Error('Email is not set up yet (MAIL_APP_PASSWORD).');
      const nodemailer = require('nodemailer');
      t = nodemailer.createTransport({ service: 'gmail', pool: true, maxConnections: 2, auth: { user: MAIL_FROM, pass: password.replace(/\s+/g, '') } });
    }
    const subject = project === 'wiof-staging' ? `[STAGING] ${mail.subject}` : mail.subject;
    await t.sendMail({
      from: { name: mail.fromName || 'World Is One Family', address: MAIL_FROM },
      replyTo: MAIL_FROM,
      to: mail.to,
      subject,
      text: mail.text,
      html: mail.html,
      headers: mail.headers || {}
    });
  };
}

module.exports = {
  MAIL_FROM,
  certificateEmail,
  escapeHtml,
  longDate,
  makeMailer,
  newUnsubscribeToken,
  siteUrl,
  tokensMatch,
  unsubscribeUrl,
  welcomeEmail
};
