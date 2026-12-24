"use client";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { fade } from "@/lib/fade";
import { MODE_EVENT, MODE_KEY, palettes, type Mode } from "@/lib/wave/palettes";

// The wrapper's data-mode is the single record of the current mode; this reads and writes it.
const root = () => document.getElementById("landing");
const current = (): Mode => (root()?.dataset.mode === "light" ? "light" : "dark");
const subscribe = (cb: () => void) => {
  window.addEventListener(MODE_EVENT, cb);
  return () => window.removeEventListener(MODE_EVENT, cb);
};
function apply(mode: Mode) {
  const el = root();
  if (el) el.dataset.mode = mode;
  document.documentElement.dataset.theme = mode; // the app uses the same choice (lib/app-theme.ts)
  window.dispatchEvent(new CustomEvent<Mode>(MODE_EVENT, { detail: mode }));
}

const GRAINS = 620;
const SECONDS = 0.75;
type Grain = { moon: [number, number]; sun: [number, number]; wait: number; bow: number; hue: number };

function makeGrains(): Grain[] {
  return Array.from({ length: GRAINS }, (_, i) => {
    const q = Math.sqrt((i + 0.5) / GRAINS) * 24;
    const a = i * 2.39996;
    let x: number, y: number;
    do { // the moon: a disc with a bite out of it
      const u = Math.sqrt(Math.random()) * 24, b = Math.random() * Math.PI * 2;
      x = Math.cos(b) * u;
      y = Math.sin(b) * u;
    } while (Math.hypot(x - 10, y + 7) < 19);
    return {
      moon: [35 + x, 36 + y], sun: [93 + Math.cos(a) * q, 36 + Math.sin(a) * q],
      wait: Math.random() * 0.34, bow: (Math.random() - 0.5) * 34, hue: Math.random(),
    };
  });
}

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const dark = palettes.dark.stops.map(channels);
const light = palettes.light.stops.map(channels);

/** k: 0 = moon, 1 = sun. */
function drawKnob(ctx: CanvasRenderingContext2D, grains: Grain[], k: number) {
  ctx.clearRect(0, 0, 128, 72);
  for (const g of grains) {
    let f = Math.min(1, Math.max(0, (k - g.wait) / 0.66));
    f = f * f * (3 - 2 * f);
    const mid = Math.sin(Math.PI * f);
    const from = g.hue < 0.6 ? dark[0] : dark[1];
    const to = g.hue < 0.5 ? light[0] : g.hue < 0.8 ? light[1] : light[2];
    ctx.fillStyle = `rgb(${from.map((c, i) => Math.round(c + (to[i] - c) * f)).join(",")})`;
    const x = g.moon[0] + (g.sun[0] - g.moon[0]) * f;
    const y = Math.min(70, Math.max(2, g.moon[1] + (g.sun[1] - g.moon[1]) * f + g.bow * mid));
    const size = 2.5 - mid * 0.7;
    ctx.fillRect(x - size / 2, y - size / 2, size, size);
  }
}

// The light/dark switch. Its knob is made of grains: they stream across and settle as a moon or a sun.
export function ModeSwitch({ label }: { label: string }) {
  const mode = useSyncExternalStore(subscribe, current, () => "dark" as Mode);
  const canvas = useRef<HTMLCanvasElement>(null);
  const knob = useRef<{ grains: Grain[]; k: number } | null>(null);

  // The inline script doesn't run on in-app navigation, so the remembered mode is read again here.
  useLayoutEffect(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      if ((saved === "light" || saved === "dark") && saved !== current()) apply(saved);
    } catch { /* storage blocked: stay on the current mode */ }
  }, []);

  // The browser shows the document's own background past the page's ends. Undone on leaving: the hidden page stays mounted.
  useEffect(() => {
    document.documentElement.style.backgroundColor = palettes[mode].bg;
    return () => { document.documentElement.style.backgroundColor = ""; };
  }, [mode]);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    // From the page, not from `mode`: on the first run that is still the server's "dark".
    const goal = current() === "light" ? 1 : 0;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!knob.current) knob.current = { grains: makeGrains(), k: goal };
    const state = knob.current;
    if (still) state.k = goal;
    drawKnob(ctx, state.grains, state.k);

    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const d = Math.min(0.05, Math.max(0, now - last) / 1000) / SECONDS;
      last = now;
      state.k = goal ? Math.min(1, state.k + d) : Math.max(0, state.k - d);
      drawKnob(ctx, state.grains, state.k);
      if (state.k !== goal) frame = requestAnimationFrame(step);
    };
    if (state.k !== goal) frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [mode]);

  return (
    <button
      type="button" role="switch" aria-checked={mode === "light"} aria-label={label}
      onClick={() => {
        const next = mode === "light" ? "dark" : "light";
        fade(() => apply(next));
        try { localStorage.setItem(MODE_KEY, next); } catch { /* not remembered, still switched */ }
      }}
      className="needs-js relative grid h-11 w-16 shrink-0 cursor-pointer place-items-center before:absolute before:inset-x-px before:inset-y-[5px] before:rounded-full before:bg-[var(--track)] before:shadow-[inset_0_0_0_1px_var(--line)]"
    >
      <canvas ref={canvas} width={128} height={72} aria-hidden="true" className="relative h-9 w-16" />
    </button>
  );
}
