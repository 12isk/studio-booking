# Legal pages: design

Approved in chat 2026-12-27. The look stays editorial.

**Why:** guests give a name, phone and email with no privacy notice, and guest data has no time limit. Both must be fixed before more studios join. GDPR (France), Ivorian law 2013-450.

## What is built
- App host: `/confidentialite` (public), `/mentions-legales` and `/conditions` (404 until `PLATFORM_LEGAL` in `lib/legal/platform.ts` is filled in: nothing is registered yet).
- Each studio site: `/mentions-legales`, `/confidentialite`, from the studio's own details, French or English. The studio is the controller, Studio Booking its processor.
- `/d/[slug]/studio`: legal name, form, number (SIRET / RCCM), address, person responsible for the site. All optional. A live studio missing name, number or address shows its owner a notice; it is never closed for it.
- Daily cleanup in SQL: guest details 3 years after the session (amounts stay), email log 12 months, lookup codes 24 hours, unanswered invitations 30 days after they expire.
- Links: studio footer, under the booking form (no checkbox), « Mes réservations », landing footer and contact form, sign-up.

## EU law (added 2026-12-27, asked by the user)
- Every privacy page: the GDPR by name, legal bases, one month to answer, US transfers (standard contractual clauses or the EU-US framework), the authority of the guest's own EU country. Ivorian studios: only "when the GDPR applies".
- Platform notice and terms (still 404): Digital Services Act (contact point, reporting, reasons for a removal), Data Act (switching), GDPR article 28, optional EU representative.
- Left out on purpose: the 14-day withdrawal right for guests. Whether a studio session is exempt is for the lawyer.

## Look
Redone 2026-12-27 from two references the user sent (Zajno, AirWeb): a huge title, a black and white picture, the lead as one large statement, three figures between hairlines, then numbered chapters with small mono labels. The pictures (`public/legal/`) are our own Blender renders, so there is no licence to follow. No cards, no icons.

## Approaches
1. **Text in code, facts from the database (chosen).** One reviewed text for everyone, versioned in git.
2. Each studio writes its own text: most would leave it empty.
3. An outside generator (iubenda and similar): a new paid service, and its look isn't ours.

## Not included
Cookie banner (only functional cookies), consumer mediator, invoicing. A lawyer reviews the text.

## Order of release
Migration first, then the code: the privacy page promises the cleanup.
