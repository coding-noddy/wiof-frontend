/**
 * SMTP mail provider (docs/EMAIL.md, "Changing the email service"). Works
 * with any service that offers SMTP: Gmail (smtp.gmail.com:465 with an app
 * password), Brevo (smtp-relay.brevo.com:587), Zoho, Amazon SES, Resend and
 * others. Only the settings and the password change.
 *
 * A provider is { send(message) }, where message is
 * { from: { name, address }, replyTo, to, subject, text, html, headers }.
 */
function createSmtpProvider({ host, port, secure, user, password }, nodemailer = require('nodemailer')) {
  const transport = nodemailer.createTransport({
    host,
    port,
    secure,
    pool: true,
    maxConnections: 2,
    auth: { user, pass: String(password || '').replace(/\s+/g, '') }
  });
  return {
    send: (m) => transport.sendMail({
      from: m.from, replyTo: m.replyTo, to: m.to, subject: m.subject, text: m.text, html: m.html, headers: m.headers || {}
    })
  };
}

module.exports = { createSmtpProvider };
