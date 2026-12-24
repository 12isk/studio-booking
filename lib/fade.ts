import { flushSync } from "react-dom";

/** Runs a change of colours as one even crossfade of the whole page (globals.css, ::view-transition). Elements'
 *  own transitions are off meanwhile: each has its own speed, which looked uneven. Where the browser can't, or
 *  under reduced motion, it changes at once. */
export function fade(change: () => void): void {
  const root = document.documentElement;
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return change();
  root.dataset.fading = "";
  const run = document.startViewTransition(() => flushSync(change));
  // A second click cuts the first fade short; only the last one may turn the transitions back on.
  current = run;
  const done = () => { if (current === run) delete root.dataset.fading; };
  run.finished.then(done, done);
  run.ready.catch(() => {}); // skipped (hidden tab, or cut short): the change itself still happened
}
let current: ViewTransition | null = null;
