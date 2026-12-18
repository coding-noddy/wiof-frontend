/**
 * Email settings (docs/EMAIL.md): which emails are sent, and through which
 * service. Admins change them in Admin → Site Settings → Emails, stored in
 * site_settings/email (admins only can read it). The service's password is
 * never stored here: it's the MAIL_PASSWORD secret in Secret Manager.
 */

/** The kinds of email, each with its own switch. */
const EMAIL_TYPES = ['signup', 'newsletter', 'certificate'];

/**
 * Used for anything not set. Certificates and newsletter emails start on
 * (user's choice, 2026-12-18); the sign-up welcome starts off until an
 * admin has seen it. Gmail's SMTP server with WIOF's account.
 */
const DEFAULT_EMAIL_SETTINGS = Object.freeze({
  types: { signup: false, newsletter: true, certificate: true },
  provider: 'smtp',
  smtp: { host: 'smtp.gmail.com', port: 465, secure: true, user: 'worldisonefamily1@gmail.com' },
  fromAddress: 'worldisonefamily1@gmail.com',
  replyTo: 'worldisonefamily1@gmail.com'
});

const str = (v, max) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null);

/** The stored settings filled in with the defaults, anything malformed ignored. */
function normaliseEmailSettings(doc) {
  const d = doc && typeof doc === 'object' ? doc : {};
  const D = DEFAULT_EMAIL_SETTINGS;
  const types = {};
  for (const t of EMAIL_TYPES) types[t] = typeof (d.types || {})[t] === 'boolean' ? d.types[t] : D.types[t];
  const s = d.smtp && typeof d.smtp === 'object' ? d.smtp : {};
  const port = Number.isInteger(s.port) && s.port > 0 && s.port < 65536 ? s.port : D.smtp.port;
  return {
    types,
    provider: str(d.provider, 40) || D.provider,
    smtp: {
      host: str(s.host, 253) || D.smtp.host,
      port,
      secure: typeof s.secure === 'boolean' ? s.secure : port === 465,
      user: str(s.user, 254) || D.smtp.user
    },
    fromAddress: str(d.fromAddress, 254) || D.fromAddress,
    replyTo: str(d.replyTo, 254) || str(d.fromAddress, 254) || D.replyTo
  };
}

/** Reads site_settings/email, kept for a minute per server instance. */
function makeSettingsLoader(db, ttlMs = 60 * 1000) {
  let cached = null;
  let at = 0;
  return async () => {
    if (cached && Date.now() - at < ttlMs) return cached;
    const snap = await db.collection('site_settings').doc('email').get();
    cached = normaliseEmailSettings(snap.exists ? snap.data() : null);
    at = Date.now();
    return cached;
  };
}

module.exports = { DEFAULT_EMAIL_SETTINGS, EMAIL_TYPES, makeSettingsLoader, normaliseEmailSettings };
