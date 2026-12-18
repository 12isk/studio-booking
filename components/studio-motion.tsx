"use client";
import { useEffect } from "react";

// Scroll motion for the public studio page: Lenis smooth scroll + GSAP ScrollTrigger.
// Loaded after the page is interactive (dynamic import, own chunk), so it never sits on the
// critical path of the 2 s mobile budget. Nothing is hidden by CSS: elements already on screen
// when this runs are left alone, only those below the fold animate in. Reduced motion: no-op.
//
// Hooks in the markup:
//   data-cover      the cover: centered frame that opens to full bleed; image drifts inside
//   data-hero       drifts down and fades under the rising cover (parallax)
//   data-photo      gallery tile: uncovers on entry, image drifts inside
//   data-reveal     fades and rises in once when it enters
//   data-stagger    its children rise in one after another
//   data-line       a hairline that draws itself from the left
//   data-count="N"  a plain integer that counts up to N, only if it is still fading in
//   data-header     gets data-scrolled once the page has moved
export function StudioMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let cleanup = () => {};
    let cancelled = false;

    void Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("lenis")]).then(
      ([{ gsap }, { ScrollTrigger }, { default: Lenis }]) => {
        if (cancelled) return;
        gsap.registerPlugin(ScrollTrigger);

        // Touch devices keep native scrolling (Lenis default); wheel and trackpad get the glide.
        const lenis = new Lenis({ lerp: 0.09, anchors: true });
        lenis.on("scroll", ScrollTrigger.update);
        const header = document.querySelector<HTMLElement>("[data-header]");
        const markHeader = () => header?.toggleAttribute("data-scrolled", window.scrollY > 8);
        lenis.on("scroll", markHeader);
        markHeader();
        const tick = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);

        const belowFold = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.92;
        const ease = "expo.out";

        const ctx = gsap.context(() => {
          // Cover: a centered frame that opens to full bleed while it rises over the hero.
          // The hero drifts down and fades slower than the scroll, so the two layers separate.
          const frame = document.querySelector<HTMLElement>("[data-cover]");
          const hero = document.querySelector<HTMLElement>("[data-hero]");
          if (frame) {
            const side = () => Math.max(20, (frame.clientWidth - 1000) / 2);
            const intro = gsap.timeline({
              scrollTrigger: { trigger: frame, start: "top 85%", end: "top 8%", scrub: 0.6, invalidateOnRefresh: true },
            });
            intro.fromTo(frame,
              { clipPath: () => `inset(0px ${side()}px 0px ${side()}px round 16px)` },
              { clipPath: "inset(0px 0px 0px 0px round 0px)", ease: "none" });
            const img = frame.querySelector("img");
            if (img) {
              gsap.fromTo(img, { yPercent: -6, scale: 1.18 }, {
                yPercent: 6, scale: 1, ease: "none",
                scrollTrigger: { trigger: frame, start: "top bottom", end: "bottom top", scrub: true },
              });
            }
          }
          if (hero) {
            gsap.to(hero, {
              yPercent: 22, autoAlpha: 0.15, ease: "none",
              scrollTrigger: { trigger: hero, start: "top top+=56", end: "bottom top", scrub: true },
            });
          }

          // Gallery: each photo uncovers from the bottom, then drifts inside its frame.
          for (const photo of gsap.utils.toArray<HTMLElement>("[data-photo]")) {
            const img = photo.querySelector("img");
            if (belowFold(photo)) {
              gsap.fromTo(photo, { clipPath: "inset(18% 0% 0% 0%)", y: 40 }, {
                clipPath: "inset(0% 0% 0% 0%)", y: 0, duration: 1.3, ease,
                scrollTrigger: { trigger: photo, start: "top 90%", once: true },
              });
            }
            if (img) {
              gsap.fromTo(img, { yPercent: -7, scale: 1.16 }, {
                yPercent: 7, scale: 1.04, ease: "none",
                scrollTrigger: { trigger: photo, start: "top bottom", end: "bottom top", scrub: true },
              });
            }
          }

          for (const el of gsap.utils.toArray<HTMLElement>("[data-reveal]")) {
            if (!belowFold(el)) continue;
            gsap.from(el, { y: 32, autoAlpha: 0, duration: 1.1, ease, scrollTrigger: { trigger: el, start: "top 88%", once: true } });
          }

          for (const list of gsap.utils.toArray<HTMLElement>("[data-stagger]")) {
            if (!belowFold(list)) continue;
            gsap.from(list.children, {
              y: 24, autoAlpha: 0, duration: 0.9, ease, stagger: 0.07,
              scrollTrigger: { trigger: list, start: "top 85%", once: true },
            });
          }

          for (const line of gsap.utils.toArray<HTMLElement>("[data-line]")) {
            if (!belowFold(line)) continue;
            gsap.from(line, { scaleX: 0, transformOrigin: "0 50%", duration: 1.4, ease, scrollTrigger: { trigger: line, start: "top 90%", once: true } });
          }

          for (const el of gsap.utils.toArray<HTMLElement>("[data-count]")) {
            const target = Number(el.dataset.count);
            if (!Number.isInteger(target) || target <= 0) continue;
            // Count only while the figure is still fading in (CSS .rise): once it is readable,
            // dropping it to 0 would look like a glitch, so a late script leaves it as is.
            if (Number(getComputedStyle(el.closest(".rise") ?? el).opacity) > 0.4) continue;
            const state = { v: 0 };
            gsap.to(state, {
              v: target, duration: 1.2, ease: "power3.out",
              onUpdate: () => { el.textContent = String(Math.round(state.v)); },
            });
          }
        });

        cleanup = () => {
          ctx.revert();
          header?.removeAttribute("data-scrolled");
          gsap.ticker.remove(tick);
          lenis.destroy();
        };
      },
    );

    return () => { cancelled = true; cleanup(); };
  }, []);

  return null;
}
