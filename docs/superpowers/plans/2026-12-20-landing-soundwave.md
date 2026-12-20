# Landing Page Soundwave Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (native execution, then one fresh Opus review of the whole branch; fix its Important findings). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the landing page with the approved dark/light page, where one particle soundwave turns into each section's shape, and give every visitor a way to get in touch.

**Architecture:** `app/page.tsx` stays a static Server Component holding all the text. Three small client pieces sit on it: the contact panel, the light/dark switch, and the canvas, whose code loads after the first paint. Decisions that can be wrong (contact links, which shape is due, the spring, the grain count) are pure functions with tests; the WebGL engine only draws what they say.

**Tech Stack:** Next.js 16, Tailwind 4, plain WebGL 1, Lenis (already installed), Vitest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-20-landing-design.md`. Look and values: `docs/superpowers/specs/2026-12-20-landing-prototype.html` (« the prototype » below).

## Global Constraints

- Branch `2026-12-20-landing-soundwave`. Ask before every push; a push to `main` deploys. No database change.
- Copy in `lib/i18n/fr.ts` first, then `en.ts`; no hardcoded strings. French text is the prototype's, except « Samedi » in place of « Sam. 19 déc. ».
- Dark: `#12dcff #3dffa2 #ffe83d #ff3d9a` on `#0b0b0c`. Light: `#ff2e88 #ff4b1f #ff8200 #f7a600` on `#f5f3ef`. Defined once, in `lib/wave/palettes.ts`.
- Dark first, whatever the device says. The mode touches only the landing page.
- Always wave, shape, wave. No grain stays behind in a shape.
- Text never waits for JavaScript. Text contrast at least 4.5:1. Touch targets 44 px. Usable at 375 px with no sideways scroll.
- Read the relevant guide in `node_modules/next/dist/docs/` before using a Next API.
- Don't stop the user's dev server on :3000 or sign them out there.

## Review Focus

1. **Leaving for `/connexion` and coming back:** `cacheComponents` can keep the page mounted but hidden, so its effects stop and start again. The wave must run again, once, not twice or frozen. Check: Task 4.
2. **A WhatsApp number typed with spaces, `+` or `00`,** or an empty setting: the link still works, or the choice is hidden. Test: Task 1.
3. **Jumping the length of the page** (End key, dragging the scrollbar): no flash of the wrong shape; grains pass through the wave. Test: Task 2.
4. **`localStorage` blocked** (private window, strict settings): the switch still works, and nothing throws. Check: Task 3.
5. **The browser drops the WebGL context** (a phone after a long time in the background): the page falls back to the plain background, and the wave returns if the context does. Check: Task 4.

## File Structure

| File | Responsibility |
|---|---|
| `lib/contact.ts` (new) | Contact links from the two settings |
| `lib/wave/palettes.ts` (new) | Colours per mode |
| `lib/wave/motion.ts` (new) | Pure: shape due, spring, grain count |
| `lib/wave/engine.ts` (new) | WebGL: shaders, buffers, loop, pointer |
| `components/landing/wave.tsx` (new) | Client: canvas, loads the engine and Lenis |
| `components/landing/mode-switch.tsx` (new) | Client: switch with the particle knob |
| `components/landing/contact.tsx` (new) | Client: button and panel |
| `app/page.tsx`, `app/globals.css` | Page and its `.landing` tokens |
| `components/session-pass.tsx` | Keeps the black pass; new sample texts |
| `lib/i18n/fr.ts`, `lib/i18n/en.ts` | `landing` texts |

---

### Task 1: Contact links

**Files:** Create `lib/contact.ts`, `tests/contact.test.ts`. Modify `lib/i18n/fr.ts`, `lib/i18n/en.ts`.

**Produces:**
```ts
export type ContactLinks = { whatsapp: string | null; email: { href: string; address: string } | null; fallback: string };
export function contactLinks(s: { whatsapp?: string; email?: string }, t: { subject: string; message: string }): ContactLinks;
```
Copy keys `landing.contact`: `button`, `title`, `whatsapp`, `whatsappHint`, `email`, `emailHint`, `code`, `codeHint`, `close`, `subject`, `message`.

- [ ] **Step 1: Write the failing tests**

```ts
const t = { subject: "Un code", message: "Bonjour, ça va ? A & B" };
it.each(["+225 07 00 00 00 00", "00225 0700000000", "2250700000000"])("normalises %s", (whatsapp) =>
  expect(contactLinks({ whatsapp }, t).whatsapp).toBe(`https://wa.me/2250700000000?text=${encodeURIComponent(t.message)}`));
it.each([undefined, "", "  ", "12"])("hides WhatsApp for %s", (whatsapp) => expect(contactLinks({ whatsapp }, t).whatsapp).toBeNull());
it("builds the email", () => expect(contactLinks({ email: " a@b.co " }, t).email).toEqual({
  address: "a@b.co", href: `mailto:a@b.co?subject=${encodeURIComponent(t.subject)}&body=${encodeURIComponent(t.message)}` }));
it("hides a bad email", () => expect(contactLinks({ email: "nope" }, t).email).toBeNull());
it("falls back: WhatsApp, then email, then the code page", () => {
  expect(contactLinks({ whatsapp: "+33612345678", email: "a@b.co" }, t).fallback).toContain("wa.me/33612345678");
  expect(contactLinks({ email: "a@b.co" }, t).fallback).toContain("mailto:");
  expect(contactLinks({}, t).fallback).toBe("/inscription");
});
```

- [ ] **Step 2:** `npx vitest run tests/contact.test.ts` → FAIL, module not found.
- [ ] **Step 3:** Implement `contactLinks`. A number is digits only after dropping a leading `00`, 8 to 15 digits. Add the copy; `message` is « Bonjour, je voudrais un code pour créer mon studio sur Studio Booking. Nom du studio : … Ville : … ».
- [ ] **Step 4:** Same command → PASS. `npm run typecheck` passes.
- [ ] **Step 5:** Commit `feat: contact links for the landing page`.

### Task 2: Movement rules

**Files:** Create `lib/wave/palettes.ts`, `lib/wave/motion.ts`, `tests/wave-motion.test.ts`.

**Produces:**
```ts
// palettes.ts
export type Mode = "dark" | "light";
export const palettes: Record<Mode, { stops: [string, string, string, string]; bg: string }>;
// motion.ts. zone: 1 to 4 (which shape); w: 0 = wave, 1 = shape; v: speed of w
export type Shape = { zone: number; w: number; v: number };
/** distances: each section's centre from the screen's centre, in screen heights. */
export function stepShape(s: Shape, distances: number[], dt: number, still?: boolean): Shape;
export type Grains = { count: number; cuts: number; first: number };
/** avg: average frame time in seconds. Called every 30 frames. */
export function tuneGrains(g: Grains, full: number, avg: number): Grains;
```

- [ ] **Step 1: Write the failing tests**

```ts
const run = (s: Shape, d: number[], seconds: number, fps = 60) => { for (let i = 0; i < seconds * fps; i++) s = stepShape(s, d, 1 / fps); return s; };
const wave = { zone: 1, w: 0, v: 0 };
it("forms in about a second, not at once", () => {
  expect(run(wave, [0, 2, 3, 4], 0.3).w).toBeLessThan(0.4);
  expect(run(wave, [0, 2, 3, 4], 1.5).w).toBeGreaterThan(0.95);
});
it("takes the same time at 30 and 120 frames a second", () =>
  expect(Math.abs(run(wave, [0, 2, 3, 4], 0.6, 30).w - run(wave, [0, 2, 3, 4], 0.6, 120).w)).toBeLessThan(0.06));
it("stays a wave between sections", () => expect(run(wave, [0.6, 0.6, 2, 3], 2).w).toBe(0));
it("goes back to the wave before another shape", () => {
  let s: Shape = { zone: 1, w: 1, v: 0 };
  for (let i = 0; i < 300; i++) { const n = stepShape(s, [3, 2, 1, 0], 1 / 60); if (n.zone !== s.zone) expect(s.w).toBeLessThan(0.02); s = n; }
  expect(s.zone).toBe(4); expect(s.w).toBeGreaterThan(0.95);
});
it("jumps straight there when motion is off", () => expect(stepShape(wave, [2, 0, 2, 3], 0, true)).toEqual({ zone: 2, w: 1, v: 0 }));
it("survives a long pause", () => { const s = stepShape(wave, [0, 2, 3, 4], 30); expect(s.w).toBeGreaterThanOrEqual(0); expect(s.w).toBeLessThanOrEqual(1); });
it("thins grains while that helps", () => {
  const a = tuneGrains({ count: 1000, cuts: 0, first: 0 }, 1000, 0.03); expect(a).toEqual({ count: 800, cuts: 1, first: 0.03 });
  expect(tuneGrains(a, 1000, 0.016)).toEqual(a);
});
it("gives them back when the screen is the limit", () => expect(tuneGrains({ count: 640, cuts: 2, first: 0.033 }, 1000, 0.033).count).toBe(1000));
```

- [ ] **Step 2:** `npx vitest run tests/wave-motion.test.ts` → FAIL.
- [ ] **Step 3:** Implement, with the prototype's numbers: pull 13, drag 7.2, `dt` capped at 0.05; the target is 1 below a distance of 0.38 and 0 above 0.46, smoothstep between (a narrow band, so stopping mid-scroll rarely leaves a half-made shape); the zone changes only when `w < 0.015`. `still`: the nearest zone, `w` 1 if under 0.5, else 0. Grains: cut by 20 % above 0.023 s, never below 35 % of `full`; after two cuts, if `avg > first * 0.88`, restore `full` and stop for good (`cuts: 9`).
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Commit `feat: movement rules for the soundwave`.

### Task 3: The page, the switch and the panel

A complete page without the wave. This is also what visitors without WebGL get.

**Files:** Modify `app/page.tsx`, `app/globals.css`, `components/session-pass.tsx`, both dictionaries. Create `components/landing/contact.tsx`, `components/landing/mode-switch.tsx`.

**Consumes:** `contactLinks`, `palettes`.
**Produces:** a wrapper `<div id="landing" class="landing" data-mode="dark">`; four empty boxes `data-shape="1"` to `"4"`, in page order; a `landing:mode` event on `window` with `detail: Mode`; `data-wave="off"` on the wrapper hides the slot and bar columns with their labels.

- [ ] **Step 1:** In `globals.css`, `.landing` overrides `--ink`, `--ink-2`, `--line` and a local `--ground` for dark, and `.landing[data-mode="light"]` for light, with the prototype's values. The wrapper paints `--ground`. Button colours come from `palettes`, set as style variables by the page.
- [ ] **Step 2:** Build the five sections, header and footer from the prototype's markup, in Tailwind. The pass takes Dirtycrooner, « Samedi », 19:00 – 23:00, 15 000 F CFA, Wave. Remove the `landing` keys nothing uses any more; keep `createStudio`.
- [ ] **Step 3:** The remembered mode: an inline script, first child of the wrapper, reads `sb-landing-mode` inside `try` and sets `data-mode` before paint (`suppressHydrationWarning` on the wrapper). The switch reads it again when it mounts, because inline scripts don't run on in-app navigation.
- [ ] **Step 4:** `mode-switch.tsx`: a 64 × 44 px button, `role="switch"`, `aria-checked` true for light, label « Mode clair ». Port the moon and sun grains from the prototype (620 grains, 0.75 s). Reduced motion: no travel.
- [ ] **Step 5:** `contact.tsx`: rendered as `<a href={links.fallback}>`; with JavaScript it opens a `<dialog>` instead. Choices with no link are left out. The email address shows as text. A click outside, Escape or « Fermer » closes it, and focus returns to the button. The page behind doesn't scroll (`html:has(dialog[open])`).
- [ ] **Step 6: Check in the browser** at 375 and 1280 px, in both modes: no sideways scroll; reload in light shows no dark flash; `/connexion` is still stone; the switch works with `localStorage` blocked; JavaScript off shows all the text and a working contact link; keyboard only reaches everything.
- [ ] **Step 7:** `npx vitest run`, `npm run typecheck`, `npm run lint` pass. Commit `feat: new landing page with contact panel and light mode`.

### Task 4: The wave

**Files:** Create `lib/wave/engine.ts`, `components/landing/wave.tsx`. Modify `app/page.tsx`.

**Consumes:** `stepShape`, `tuneGrains`, `palettes`, the `data-shape` boxes, `landing:mode`.
**Produces:**
```ts
export type WaveEngine = { setMode(mode: Mode): void; destroy(): void };
/** Null when WebGL is missing or the shaders don't compile. */
export function createWave(canvas: HTMLCanvasElement, boxes: HTMLElement[], o: { mode: Mode; still: boolean }): WaveEngine | null;
```

- [ ] **Step 1:** Port the prototype's shaders and drawing as they are: five shapes, pointer swell and push (`3 + 7 × speed` px), ring (10 px), colours eased on a mode change. Its inline zone, spring and grain code is replaced by Task 2's functions. Within 60 px of the page's end, the last box counts as distance 0, so the final line always completes. Leave out the frame counter.
- [ ] **Step 2:** `still`: draw only on scroll, resize and mode change, with time frozen and no pointer effect.
- [ ] **Step 3:** `wave.tsx`: a fixed `aria-hidden` canvas behind the text. After mount, `import()` the engine and Lenis (`lerp: 0.085, anchors: true`; not under reduced motion). `createWave` returning null, or a lost context, sets `data-wave="off"`; a restored context rebuilds the engine and removes it.
- [ ] **Step 4:** `destroy()` stops the loop, removes every listener and deletes its buffers and program, but keeps the context, because the same canvas may be started again. The loop also stops while the tab is hidden.
- [ ] **Step 5: Check in the browser**, against the prototype side by side, at 375 and 1280 px in both modes: each shape, the return to the wave between shapes, End (the last line is complete) then Home, a mode change in the middle of a shape, reduced motion. Go to `/connexion` and press Back three times: one loop running (count `requestAnimationFrame` callbacks for a second). Force a lost context with `WEBGL_lose_context`, then restore it. No console errors.
- [ ] **Step 6: Check the load:** in a production build, the text paints without waiting for the engine's file, and the engine is a separate file.
- [ ] **Step 7:** Tests, typecheck, lint pass. Commit `feat: particle soundwave on the landing page`.

### Task 5: Review, ship, document

- [ ] **Step 1:** `npx vitest run`, `npm run typecheck`, `npm run lint`, `npm run build`.
- [ ] **Step 2:** One fresh Opus review of the branch, with this plan's Review Focus. Fix the Important findings.
- [ ] **Step 3: User:** adds `NEXT_PUBLIC_CONTACT_WHATSAPP` and `NEXT_PUBLIC_CONTACT_EMAIL` in Vercel. They are read at build time, so this comes before the deploy. Without them, only « J'ai déjà un code » shows.
- [ ] **Step 4: Ask before pushing.** Then check live: the landing page, `/connexion`, `/inscription`, and Akan Music's three public pages (text unchanged).
- [ ] **Step 5: User:** opens the live page on a phone: smooth, and all three contact choices open the right place.
- [ ] **Step 6:** Document both settings in `docs/setup-checklist.md`. In `CLAUDE.md`: the landing page's look, its motion exception and `lib/wave/`, `components/landing/` in the layout. Update the vault hub and Build Log.
