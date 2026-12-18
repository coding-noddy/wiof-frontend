# Email

Status: built in 9.18.0 (18 December 2026). This is the free, basic version. The weekly newsletter is a later step ([WEEKLY_EMAIL_PLAN.md](WEEKLY_EMAIL_PLAN.md)).

Admins control everything in **Admin → Site Settings → Emails**:
- which kinds of email are sent;
- which sending service is used;
- a **Send me a test** button.

## The kinds of email

Each kind has its own on/off switch (`site_settings/email.types`).

| Switch | Email | When | From (name shown) | Starts |
| --- | --- | --- | --- | --- |
| `signup` | **Welcome**, introducing the member's **WIOF Buddy** if they have one | Once per new member. While Buddy is open, it goes when they reveal their buddy (`welcomeWithBuddy`). While Buddy is closed, it goes when they first sign in (`welcomeOnSignUp`). | World Is One Family | **Off** |
| `newsletter` | **Welcome**, with an unsubscribe link | Someone subscribes, or subscribes again after unsubscribing | World Is One Family | On |
| `newsletter` | **"You're unsubscribed"** | Someone unsubscribes (only the first time) | World Is One Family | On |
| `certificate` | **Your certificate**, with its link and ID | An admin issues with "Email each person their certificate" ticked (the default), or presses the envelope button on one certificate | ClimatEnlighten (for workshop certificates) | On |

The templates are in [functions/emails.js](../functions/emails.js), and what happens around them (records, once-only, unsubscribing) is in [functions/email-flows.js](../functions/email-flows.js).

**Sign-up welcome details:**
- It's sent **once ever** per member. The record `email_sent/welcome_{uid}` is made before sending and removed if sending fails, so a later try can go.
- It goes **only to people who first signed in within the last 7 days**. So long-time members who reveal a buddy on Buddy's opening day don't get a "Welcome".
- **The buddy section** has:
  - the photo (the JPEG version, which every email program shows) and its required credit;
  - the common and scientific names;
  - the region and conservation status;
  - a link to the buddy's page.
- **While Buddy is open,** someone who never reveals a buddy never gets the welcome.

## The sending service (pluggable)

- **Today:** any service that offers **SMTP**, the standard way of sending email. Gmail, Brevo, Zoho, Amazon SES, Resend and others all do.
- **The settings** are in Site Settings: server, port, secure connection, username, from address and reply-to address. The page offers presets for Gmail, Brevo and Zoho.
- **The password is never stored in the settings.** It's the **`MAIL_PASSWORD`** secret in Google Secret Manager, given only to the functions that send.
- **The code:** [functions/mail-providers/](../functions/mail-providers/). `smtp.js` is the SMTP provider; `index.js` picks one by `site_settings/email.provider`.
- **Adding a service that sends through its own web API** (for example Brevo's or Resend's API instead of SMTP): add one file there that returns `{ send(message) }`, list it in `index.js`, and allow its name in `firestore.rules` (`validEmailSettings`) and in `src/app/models/EmailSettings.ts`.

**Starts with:**
- Gmail's server (`smtp.gmail.com`, port 465);
- username and from address worldisonefamily1@gmail.com;
- a Gmail app password as `MAIL_PASSWORD`.

**Gmail limits:** about **500 emails a day**. That's plenty for these emails, but not for a newsletter to everyone; for that, move to Brevo or similar, with our own domain.

**On staging,** subjects start with `[STAGING]`; test emails start with `[TEST]`.

## If sending fails

Nothing else breaks:
- **Certificates:** still issued. The admin page shows "Failed" in the Emailed column, with the reason when you hover over it. The envelope button tries again.
- **Sign-ups and subscriptions:** still saved.
- **Unsubscribing:** still happens.
- **Testing a new service:** "Send me a test" shows the service's own error message.

## Records

- **`site_settings/email`:** the settings above. Only admins can read or change it. The rules refuse unknown fields, including any password field.
- **`certificates/{id}`** (private):
  - `emailedAt` (last sent) and `emailCount`;
  - `emailError` (why the last try failed, if it did).
- **`Subscriptions/{id}`:**
  - `unsubscribeToken`: a random secret in that person's unsubscribe link, left out of the admin Excel export;
  - `welcomedAt`;
  - `unsubscribed`, `unsubscribedAt` and `resubscribedAt`.
  - Admin → Subscribers shows each person's status.
- **`email_sent/welcome_{uid}`:** that a member was welcomed. Server only.

## Unsubscribing

- The newsletter welcome has an **Unsubscribe** link to `/unsubscribe?s=<subscriber id>&t=<token>`, and a `List-Unsubscribe` header so email programs can show their own unsubscribe button.
- The page asks for **one click** rather than unsubscribing as soon as it opens, because some email programs open links by themselves to scan them.
- Subscribing again later puts the person back on the list and sends one new welcome.
- Certificate and sign-up emails are one-off messages about the person's own account or workshop, not marketing, so they carry no unsubscribe link.

## Setting it up (once per Firebase project)

These steps are for the Gmail starting point.

1. **Sign in to worldisonefamily1@gmail.com** and turn on **2-Step Verification**: Google Account → Security → 2-Step Verification. App passwords need it.
2. **Create an app password** at myaccount.google.com/apppasswords. Name it "WIOF website". Google shows a 16-letter password **once**. Don't send it to anyone, including in chat.
3. **Store it as the secret** for each project. Run this in the project folder and paste the password when asked (it isn't shown as you type):

   ```
   npx firebase functions:secrets:set MAIL_PASSWORD --project wiof-staging
   npx firebase functions:secrets:set MAIL_PASSWORD --project wiof-production
   ```

   The same app password can be used for both projects.
4. **Deploy with `-Backend`.** The deploy fails if the secret doesn't exist yet, so do step 3 first.
5. In Admin → Site Settings → Emails, **send yourself a test** of each kind.

## Changing to another service later

1. Create the account with the new service and get its **SMTP details**: server, port, username and password. Services with their own domain also ask you to add DNS records (SPF, DKIM, DMARC) for worldisonefamily.com.
2. **Set the new password:** run `npx firebase functions:secrets:set MAIL_PASSWORD --project <project>` with the new service's password.
3. **Redeploy the backend.** Functions read the secret's version from when they were deployed.
4. In Site Settings → Emails, **fill in the new server details and from address** (use a preset if there is one), save, and **send yourself a test**.

**If the password is ever exposed,** revoke it with the service (for Gmail, at myaccount.google.com/apppasswords), then follow steps 2 and 3 with a new one. Changing the Gmail account's own password also cancels all its app passwords.
