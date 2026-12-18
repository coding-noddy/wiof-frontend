/**
 * Mail providers: how an email leaves WIOF. Pick one with
 * site_settings/email.provider (Admin → Site Settings → Emails).
 *
 * To add a service that sends through its own web API instead of SMTP
 * (for example Brevo's or Resend's API): add a file here that returns
 * { send(message) }, list it below, and allow its name in firestore.rules
 * and the Site Settings page.
 */
const { createSmtpProvider } = require('./smtp');

const PROVIDERS = {
  smtp: (settings, password) => createSmtpProvider({ ...settings.smtp, password })
};

function createProvider(settings, password) {
  const make = PROVIDERS[settings.provider];
  if (!make) throw new Error(`Unknown email provider "${settings.provider}".`);
  if (!password) throw new Error('Email is not set up yet (MAIL_PASSWORD).');
  return make(settings, password);
}

module.exports = { PROVIDERS, createProvider };
