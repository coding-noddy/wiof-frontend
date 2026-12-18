# Email

Status: built in 9.18.0 (18 Dec 2026). This is the free, basic version: two kinds of email, sent from WIOF's Gmail account. The weekly newsletter is a later step ([WEEKLY_EMAIL_PLAN.md](WEEKLY_EMAIL_PLAN.md)).

## What is sent

| Email | When | From (name shown) | Code |
| --- | --- | --- | --- |
| **Your certificate** | An admin issues certificates with **"Email each person their certificate"** ticked (the default), or presses the envelope button on one certificate | ClimatEnlighten (for workshop certificates) | `certificateEmail` in [functions/emails.js](../functions/emails.js) |
| **Welcome** | Someone subscribes to the newsletter, or subscribes again after unsubscribing. Not sent twice, and not sent to people who subscribed before 9.18.0. | World Is One Family | `welcomeEmail` |

Every email comes from **worldisonefamily1@gmail.com**, and replies go to that inbox. On staging, subjects start with `[STAGING]`.

## How it is sent

- **Gmail's own mail server**, logged in with an **app password** for worldisonefamily1@gmail.com. The app password is kept in Google Secret Manager as `MAIL_APP_PASSWORD` and given only to the functions that send (`issueCertificates`, `resendCertificateEmail`, `subscribe`).
- **Limit:** Gmail allows about **500 emails a day** from one account. That's plenty for certificates and welcome emails. It isn't enough for a newsletter to everyone; that needs a service such as Brevo, with our own domain.
- **If sending fails** (for example, the app password was changed), nothing else breaks:
  - **Certificates** are still issued, and the admin page shows "Failed" in the Emailed column, with the reason when you hover over it. Press the envelope button to try again.
  - **Sign-ups** are still saved.

## Records

- **`certificates/{id}`** (private): `emailedAt` (last sent), `emailCount`, and `emailError` (why the last try failed, if it did). The public copy never has these.
- **`Subscriptions/{id}`**:
  - `unsubscribeToken`: a random secret used in that person's unsubscribe link. It's left out of the admin Excel export.
  - `welcomedAt`.
  - `unsubscribed`, `unsubscribedAt` and `resubscribedAt`.
  - Admin → Subscribers shows each person's status.

## Unsubscribing

- The welcome email has an **Unsubscribe** link to `/unsubscribe?s=<subscriber id>&t=<token>`, and a `List-Unsubscribe` header so email programs can show their own unsubscribe button.
- The page asks for **one click** rather than unsubscribing as soon as it opens, because some email programs open links by themselves to scan them.
- Subscribing again later puts the person back on the list and sends one new welcome email.
- Certificate emails don't carry an unsubscribe link. They're one-off messages about something the person took part in, not marketing.

## Setting it up (once per Firebase project)

1. **Sign in to worldisonefamily1@gmail.com** and turn on **2-Step Verification**: Google Account → Security → 2-Step Verification. App passwords need it.
2. **Create an app password:** Google Account → Security → 2-Step Verification → **App passwords** (or go to myaccount.google.com/apppasswords). Name it "WIOF website". Google shows a 16-letter password **once**. Don't send it to anyone, including in chat.
3. **Store it as a secret** for each project. Run this in the project folder and paste the password when asked (it isn't shown as you type):

   ```
   npx firebase functions:secrets:set MAIL_APP_PASSWORD --project wiof-staging
   npx firebase functions:secrets:set MAIL_APP_PASSWORD --project wiof-production
   ```

   The same app password can be used for both projects.
4. **Deploy with `-Backend`.** The deploy fails if the secret doesn't exist yet, so do step 3 first.

**Changing or revoking it:** if the app password is ever exposed, delete it at myaccount.google.com/apppasswords, create a new one, set it again (step 3) and redeploy the backend. Changing the Gmail account's own password also cancels all app passwords.
