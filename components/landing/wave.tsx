"use client";
import { useEffect, useRef } from "react";
import type { WaveEngine } from "@/lib/wave/engine";
import { smoothstep } from "@/lib/wave/motion";
import { MODE_EVENT, type Mode } from "@/lib/wave/palettes";

// The canvas behind the landing page. The engine and the smooth scrolling are separate files, loaded after the
// page is drawn, so the text never waits for them. Without WebGL, data-wave="off" hides the empty places.
// digits: the 404 page (components/landing/lost.tsx). It has nothing to scroll, so no smooth scrolling either.
export function Wave({ digits = false }: { digits?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const page = canvas?.closest<HTMLElement>(".landing");
    if (!canvas || !page) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const off = new AbortController();
    let engine: WaveEngine | null = null;
    let stopScroll = () => {};

    const show = (on: boolean) => {
      canvas.style.opacity = on ? "1" : "0";
      if (on) delete page.dataset.wave;
      else page.dataset.wave = "off";
    };

    // Setting up WebGL can hold up a slow phone: wait until the text has been painted.
    const painted = new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done)));
    void painted.then(() => off.signal.aborted ? null : Promise.all([import("@/lib/wave/engine"), still || digits ? null : import("lenis")])).then((loaded) => {
      if (!loaded || off.signal.aborted) return;
      const [{ createWave }, lenis] = loaded;
      // Before the engine, so the page has moved by the time the grains look for their places.
      if (lenis) {
        // lerp: a wheel tick settles in about a quarter of a second. Lower feels like lag.
        // The contact button crosses the whole page: a slow start and end, or it reads as a jump.
        const scroll = new lenis.default({ lerp: 0.16, anchors: { duration: 1.2, easing: (x) => smoothstep(0, 1, x) } });
        // Its own loop, started before the engine's: each frame moves the page first, then draws the wave there.
        // (autoRaf starts and stops its loop, so it could run second and leave the wave a frame behind the text.)
        let frame = requestAnimationFrame(function tick(time) {
          scroll.raf(time);
          frame = requestAnimationFrame(tick);
        });
        stopScroll = () => { cancelAnimationFrame(frame); scroll.destroy(); };
      }
      const start = () => {
        engine?.destroy();
        show(true); // the places must have a size before the engine measures them
        const boxes = [...page.querySelectorAll<HTMLElement>("[data-shape]")];
        engine = createWave(canvas, boxes, { mode: page.dataset.mode === "light" ? "light" : "dark", still, digits });
        if (!engine) show(false);
      };
      start();

      canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault(); // lets the browser give it back
        engine?.destroy();
        engine = null;
        show(false);
      }, { signal: off.signal });
      canvas.addEventListener("webglcontextrestored", start, { signal: off.signal });
      window.addEventListener(MODE_EVENT, (e) => engine?.setMode((e as CustomEvent<Mode>).detail), { signal: off.signal });
    }).catch(() => { if (!off.signal.aborted) show(false); });

    return () => {
      off.abort();
      engine?.destroy();
      stopScroll();
    };
  }, [digits]);

  return (
    <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 size-full opacity-0 motion-safe:transition-opacity motion-safe:duration-700" />
  );
}
