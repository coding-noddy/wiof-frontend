/**
 * Email settings (docs/EMAIL.md; functions/email-settings.js has the same
 * defaults): which emails go, and through which service. Stored in
 * site_settings/email, which only admins can read. The service's password
 * is never here: it's the MAIL_PASSWORD secret.
 */
export type EmailType = 'signup' | 'newsletter' | 'certificate';

export interface EmailSettings {
  types: Record<EmailType, boolean>;
  /** Only SMTP for now; another kind of service is one file in functions/mail-providers. */
  provider: 'smtp';
  smtp: { host: string; port: number; secure: boolean; user: string };
  fromAddress: string;
  replyTo: string;
}

export const EMAIL_TYPES: { type: EmailType; label: string; description: string }[] = [
  {
    type: 'signup',
    label: 'Sign up',
    description:
      "One welcome email for each new member. While WIOF Buddy is open it goes when they reveal their buddy, and introduces it; while Buddy is closed it goes when they first sign in."
  },
  {
    type: 'newsletter',
    label: 'Newsletter: subscribe and unsubscribe',
    description: 'A welcome email (with an unsubscribe link) when someone subscribes, and a short confirmation when they unsubscribe.'
  },
  {
    type: 'certificate',
    label: 'Certificates',
    description: 'Lets admins email people their certificate when issuing it ("Email each person"), and resend one from Admin → Certificates.'
  }
];

export const DEFAULT_EMAIL_SETTINGS: EmailSettings = {
  types: { signup: false, newsletter: true, certificate: true },
  provider: 'smtp',
  smtp: { host: 'smtp.gmail.com', port: 465, secure: true, user: 'worldisonefamily1@gmail.com' },
  fromAddress: 'worldisonefamily1@gmail.com',
  replyTo: 'worldisonefamily1@gmail.com'
};

/** The stored settings filled in with the defaults. */
export function withEmailDefaults(doc: Partial<EmailSettings> | null | undefined): EmailSettings {
  const d = DEFAULT_EMAIL_SETTINGS;
  return {
    types: { ...d.types, ...(doc?.types || {}) },
    provider: 'smtp',
    smtp: { ...d.smtp, ...(doc?.smtp || {}) },
    fromAddress: doc?.fromAddress || d.fromAddress,
    replyTo: doc?.replyTo || doc?.fromAddress || d.replyTo
  };
}

/** Common SMTP services, to fill in the server settings. */
export const SMTP_PRESETS: { name: string; host: string; port: number; secure: boolean; note: string }[] = [
  { name: 'Gmail', host: 'smtp.gmail.com', port: 465, secure: true, note: 'Username: the Gmail address. Password: an app password (needs 2-Step Verification). About 500 emails a day.' },
  { name: 'Brevo', host: 'smtp-relay.brevo.com', port: 587, secure: false, note: 'Username and password: the SMTP login shown in Brevo → SMTP & API. Free for 300 emails a day.' },
  { name: 'Zoho Mail', host: 'smtp.zoho.com', port: 465, secure: true, note: 'Username: the Zoho address. Password: an app-specific password.' }
];
