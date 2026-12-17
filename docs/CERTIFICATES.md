# Certificates

Version 9.17.0. WIOF issues certificates to people who took part in a ClimatEnlighten workshop. People see them when they sign in with the email they registered with, and anyone can check one is genuine.

## The idea in one paragraph

A certificate is a **record, not an image**. It holds an ID, a name, an email, the workshop, the type and a status. The website draws the certificate from that record each time someone opens it, so no image or PDF files are stored. When the person downloads it, the browser makes the PDF. If a name is spelled wrong, an admin fixes the record and every copy shows the fix from then on, including the link already shared on LinkedIn.

## The process

### For an admin (Admin → Certificates)

1. **Pick the workshop.** Only workshops that have ended can be chosen. In Admin → Workshops, a past workshop has a ribbon button that opens this page with that workshop already chosen.
2. **Paste who took part,** one person per line. These shapes all work:
   - "Name, email" or "email, Name";
   - two columns copied from a spreadsheet or the Google Form responses;
   - "Name &lt;email&gt;".

   A header row and blank lines are skipped.
3. **Choose the type:**
   - *Participation* (attended), the default;
   - *Completion* (finished the work set), for later longer programmes.
4. **Check the list.** Every line shows as Ready or with the problem:
   - no email;
   - no name;
   - in the list twice;
   - already has a certificate for this workshop.

   A preview shows the first person's certificate.
5. **Issue.** The server gives each person a certificate ID such as `WIOF-7KQ3-M9XD`. Bad lines are left out and reported; the rest are issued.
6. **Tell people.** "Copy list with links" copies a Name / Email / ID / Link table. Paste it into a spreadsheet or mail merge to email everyone their link. The site doesn't send email itself.
7. **Fix mistakes:**
   - **Fix the name:** keeps the same ID and link.
   - **Revoke:** the public page then says it was revoked, and it leaves the person's My Certificates. The reason you give is seen only by admins.
   - **Restore:** undoes a revoke.

   Certificates are never deleted, so a link someone has already seen never breaks without explanation.

"Find someone's certificates" searches by email across all workshops.

### For the person who took part

- **The menus:** *My Certificates* appears in the avatar menu and the mobile menu once they have at least one certificate. It's also linked from the footer and from the Past Workshops section of the ClimatEnlighten page.
- **`/my-certificates`:** lists the certificates issued to the email they signed in with.
  - Signed out, the page explains which account to use and offers Google sign-in.
  - With no certificates, it says which email they're signed in as and how to switch accounts.
- **Opening one** (`/certificate/WIOF-…`) shows the certificate with these buttons:
  - **Download PDF:** opens the print window with only the certificate, on one A4 landscape page. Choose "Save as PDF".
  - **Add to LinkedIn:** shown to the owner only. It uses LinkedIn's add-certification link, pre-filled with the name, month, year, link and ID.
  - **Share link.**

### For anyone checking a certificate (an employer, a school)

- **`/certificate/WIOF-…`** shows the certificate with a banner:
  - "Genuine certificate: issued by World Is One Family to *name* for *workshop*, *date*", or
  - "This certificate has been revoked".
- **`/certificate`** has a box for typing an ID from a printed copy. Lower case, spaces or a missing "WIOF-" are tidied up.
- **Link previews:** when the link is shared on WhatsApp or LinkedIn, the preview shows the person's name and the workshop, and never the email.

## Data

| Collection | Holds | Who reads it | Who writes it |
| --- | --- | --- | --- |
| `certificates/{certId}` | certId, kind, programType, programId, programTitle, programDate, issuer, recipientName, recipientEmail (lower case), status, source, issuedAt/By, updatedAt/By, revokedAt, revokeReason | admins; the member signed in with that email (Google-verified) | Cloud Functions only |
| `certificate_public/{certId}` | certId, kind, programType, programTitle, programDate, issuer, recipientName, status, issuedAt (**no email**) | anyone, one at a time by ID; listing only for admins | Cloud Functions only |
| `certificate_keys/{type__programId__sha256(email)}` | certId | nobody | Cloud Functions only |

- **Snapshot of the workshop:** the certificate copies the workshop's title and date when it is issued, so later edits to the workshop, or deleting it, don't change certificates already given.
- **One per person per workshop:** `certificate_keys` stops a second certificate. Issuing the same list twice is harmless: people who already have one are reported as "already had one".
- **IDs:** 8 characters from 32 letters and digits, with no 0/O or 1/I, which gives about a trillion possibilities. Certificates can't be listed publicly, so IDs can't be harvested.

## Security

- **Writes:** all go through two admin-only callables, `issueCertificates` and `updateCertificate` ([functions/certificates.js](../functions/certificates.js)). The browser can't write any certificate data; the rules allow `write: if false`.
- **Matching by email is safe here** because members sign in with Google only, and the rule also requires `email_verified == true`.
  - If email/password sign-up is ever opened to the public, it must verify emails first. Otherwise someone could register with another person's address.
- **Checks on issuing:**
  - the workshop must exist and must have ended (its end time in IST, or midnight);
  - names are 2–80 characters with control characters and `<>` removed;
  - emails are validated;
  - at most 200 people per call.
- **Tests:**
  - unit tests in `functions/certificates.test.js`, `functions/social-meta.test.js` and `src/app/models/Certificate.spec.ts`;
  - rules tests in `tests/rules/firestore.rules.test.js` (an unverified email, another person's email, listing public certificates, and client writes are all refused).

## Privacy

- **What's shown publicly:** the name, workshop and date are on the public certificate. That's the point of a certificate the person chooses to share. The email is never public.
- **Account deletion:** certificates belong to an email, not an account, so deleting a WIOF account doesn't delete them. They stay checkable for anyone the person already showed them to. To withdraw one, the person emails WIOF and an admin revokes it. The privacy policy and `/delete-account` say this.

## Built so courses and registrations fit later

- **Courses:**
  - Add `course` to `PROGRAMS` in `functions/certificates.js`: its collection, title, date and when it counts as over.
  - Add the same to `CertificateProgramType`.
  - The records, pages and rules already carry `programType`, and the certificate wording already reads "…the ClimatEnlighten course" for a course.
- **Registrations on WIOF** (planned: name, email, age and so on):
  - Add a `workshop_registrations` collection.
  - On the admin page, the paste box gains a second source: "Registered for this workshop", with a tick box per person (attended or not).
  - The issuing call stays the same: it already takes `{ name, email }` per person and records `source` (`manual` today, `registration` then). It would also carry `registrationId`.
  - Under-18s: name rules on public pages follow the same DPDP care as Buddy stories. Decide this when registration is built.
- **Possible next steps:**
  - a Passport stamp for a first certificate;
  - a QR code on the printed certificate pointing to its check page;
  - emailing people their link automatically once the site can send email.
