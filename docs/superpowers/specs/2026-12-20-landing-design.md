# Landing page design: the particle soundwave

Approved 2026-12-20, with a gentler touch effect (done in the prototype). Nothing built in the app.
Look and movement: `2026-12-20-landing-prototype.html` (open it in a browser). It is a throwaway: copy its values, not its structure. Where it and this document differ, this document wins.

## Why
Today's landing page (`app/page.tsx`) is calm stone with a black pass. The owner wants it colourful and alive, with a particle soundwave that reacts to the mouse, or to scrolling on a phone. It must still do its job: a studio owner understands the product and gets in touch. Sign-up needs a code, so today a visitor without one has no next step.

## Goals
- The wave is the first thing seen, and it leads the visitor down the page.
- Every visitor has a next step: WhatsApp, email, or their code.
- First screen readable in under 2 s on a slow phone, before the animation has loaded.

## Not in scope
Prices, testimonials, a request form (no new table), a language switch, a new logo, and the look of sign-in, sign-up, the dashboard or studio sites. Those stay stone, so moving from the dark landing page to sign-in changes the look.

## Must not happen
- Text that waits for the animation, or is hard to read over it.
- A phone that stutters or heats up for decoration.
- Copy that promises what the app doesn't do. Mobile money deposits are confirmed by the studio, not automatically.

## The page

| Section | Text | Shape the grains make |
|---|---|---|
| Top | Headline, one sentence, « Nous contacter » | The big wave |
| En ligne en trois étapes | Describe the studio, choose the rules, share the link | A thin line with three growing pulses, one per step |
| Vos clients réservent sans vous appeler | One paragraph, the black session pass | A week of time slots; Saturday's is lit, matching the pass |
| Votre journée, heure par heure | One paragraph, three sessions | One level bar per hour, 10 to 22; tall when booked, low when free |
| Prêt à ouvrir vos réservations ? | One sentence, « Nous contacter » | A flat line with one pulse crossing it |

The header holds the logo, the light/dark switch and « Se connecter ». The footer stays. French copy as in the prototype, English beside it in `en.ts`.

**Sample clients:** Likmawrld (10:00 – 13:00, Voix), AyBee (14:00 – 18:00, Mixage), Dirtycrooner (19:00 – 23:00, Enregistrement, also on the pass). The owner says Likmawrld and Dirtycrooner agreed to appear; AyBee is invented. The pass says « Samedi » instead of a date, so it never looks old. A small line marks them as sample bookings.

## The wave
- One canvas, fixed behind the whole page. The wave sits low on the first screen, about two thirds of its height on a computer and half on a phone, then moves to the middle and dims a little.
- **The order is always wave, shape, wave.** The full wave is visible before a change. Then every grain goes into the shape, with nothing left behind. Past the section, they return to the wave.
- **Scrolling picks the target; a spring does the moving.** A change takes about a second however fast the page scrolls. Neighbouring grains drift together.
- **Mouse:** the wave swells near the cursor, more when it moves fast, and grains part around it slightly: they brighten more than they move, so slots and bars keep their shape. **Scrolling:** the wave swells with speed. **Click or tap** on an empty spot sends out a soft ring of light that barely moves the grains.
- Colour follows loudness, like a level meter: four colours per mode, quiet to loud.

| Mode | Colours | Background |
|---|---|---|
| Dark (« Néon nuit ») | `#12dcff` `#3dffa2` `#ffe83d` `#ff3d9a` | `#0b0b0c` |
| Light (« Braise ») | `#ff2e88` `#ff4b1f` `#ff8200` `#f7a600` | `#f5f3ef` |

The colours live in one place, because the owner may change them.

## Light and dark
Everyone sees dark first, whatever their device says. The switch is shaped like Apple's. Its knob is made of grains: a moon in dark, a sun in light. On a press, the grains stream across and change colour in about three quarters of a second. The choice is remembered on that device and applied before the page is drawn, so a returning visitor never sees a flash of dark. It affects the landing page only.

## Contact
« Nous contacter » opens a small panel, at the bottom of the screen on a phone:
1. **WhatsApp:** a chat with a message already written.
2. **E-mail:** an email with the subject and message already written. The address is also shown as text, for devices with no mail app.
3. **J'ai déjà un code:** `/inscription`.

Message: « Bonjour, je voudrais un code pour créer mon studio sur Studio Booking. Nom du studio : … Ville : … »

The app stores nothing. The number and address are two public settings (environment variables). A missing one hides its choice, so the page can be built before the owner supplies them. Both are needed before launch.

## When things are missing
- **Reduced motion:** a still wave, still shapes that change without travelling, and a switch that flips at once.
- **No WebGL:** the plain background. The text, the pass and the list still say everything; the slot and bar areas, with their labels, are left out.
- **No JavaScript:** the page reads normally in dark, and « Nous contacter » is a plain link to WhatsApp, else email, else `/inscription`.
- **Slow device:** fewer grains. If that doesn't help, the limit is the screen or a battery saver, and the grains come back.
- **Tab in the background:** the animation stops.
- The canvas is hidden from screen readers. The switch and the panel work by keyboard, and closing the panel returns to the button.

## Approaches
1. **Our own small WebGL wave (chosen by the owner, 2026-12-20).** The graphics chip does all the movement, with no new dependency.
2. Adapt the pasted « Particle Agent » component. Most of it draws a head, arms and eyes, and it moves every grain on the main processor each frame. Too heavy for phones.
3. Three.js. Easier to extend into 3D, but a large download for one effect.

## Left to the builder
- The page stays a static Server Component. The canvas, switch and panel are client pieces, and the canvas code loads after the first paint.
- Smooth wheel scrolling uses Lenis, already in the app, loaded the same way as on studio pages. Touch scrolling stays native.
- Starting point: 92,000 grains on a computer, 34,000 on a phone.
- The pure parts (contact links, which shape is due, the spring) get unit tests. The look is checked in the browser at 375 and 1280 px, in both modes.
- `landing.createStudio` is also used on `/d`, so it stays. Remove only landing texts nothing uses.
- Afterwards, update the « Design » and motion rules in `CLAUDE.md`: they call the landing page stone and allow only CSS motion there.

## Done when
- The page matches the prototype on a computer and on the owner's phone, at 50 frames a second or more on both.
- The three contact choices open the right place.
- Text passes 4.5:1 contrast against the background in both modes.
- Tests, typecheck, lint and build pass. The owner approves the push, since a push to `main` deploys.

## From the owner
- WhatsApp number and public email address.
- One look at the prototype on a real phone: the only speed test so far was on a computer (60 a second).
