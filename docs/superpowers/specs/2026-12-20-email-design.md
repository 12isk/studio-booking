# Email design

Approved 2026-12-20 ("save it, we can alter more later"). Nothing built yet. Look: `2026-12-20-email-mockups.html` (made by `2026-12-20-email-mockups.py`, sample data).

## Why
Guests must trust the email enough to send a deposit, and see at once which studio it comes from. Today's emails are plain text and a five-row table that could come from any company.

## Scope
All emails: the 14 booking emails, lookup code, evening digest, refund alerts, sign-up / invitation / setup reminder links, and Supabase's two (password reset, sign-in link), which are pasted into its dashboard in French.
Not in scope: new emails, new sending rules, a new logo (the owner draws it later; the tape reels mark stays until then).

## Design
- **Ticket header** on every email about one booking: the booking page's black ticket. Label + reference, date, time, room, then two amounts.
- **The ticket shows whether the session stands.** Black with a sound wave: it does. Paper, dashed line, time struck out, no movement: cancelled, declined, expired, paid too late.
- **No ticket** for digest, refund alerts, codes and links: logo, short title, content, one button.
- **Sender:** guests see the studio's logo (its name alone if it has none; the name is always text, as some Outlook versions can't show WebP). Owners and staff see Studio Booking.
- **Order:** ticket, title saying what happened, body, white card for numbers or lists, at most one full-width button, small footer (studio, address, reply).
- **Sizes, golden ratio from the body:** body and buttons 15, titles 24, time and codes 39; 19 halfway for studio name, date, amounts, numbers; labels 13 (off the scale, to stay readable).
- **Type:** system sans; monospace for times, amounts, references, numbers, codes. Spacing as in the mockup; payment numbers stay looser because guests copy them.
- **Movement:** one per email. A sound wave crosses the ticket once in about 5 s and stops; first and last frames are the full wave. CSS slide-in where supported, off under `prefers-reduced-motion`.
- **Content unchanged**, plus the balance left to pay at the studio and a « Voir ma réservation » button for guests.

## Approaches
1. Plain HTML strings from shared helpers in `lib/email/` (recommended, to confirm in the plan): no new dependency, pure functions stay easy to test.
2. React Email: nicer to write, one more dependency for about 20 emails.
3. Resend's hosted templates: wording would leave the i18n files.

## Left to the builder
- The wave is one hosted GIF (about 73 KB) under the app's own address, with empty alt text.
- Notches are half circles in the background colour (masks are stripped); old Outlook shows square corners.
- Check in Gmail (web, phone), Apple Mail and dark mode with samples to the owner.
- Own branch, after week 6 is live.

## Rejected on the way
Editorial version with very large type; turning tape reels (reads as cinema, not a recording studio).
