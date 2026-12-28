import type { CSSProperties, ReactNode } from "react";
import { InlineScript } from "@/components/inline-script";
import { MODE_KEY, palettes } from "@/lib/wave/palettes";

const colours = {
  "--dark-ground": palettes.dark.bg, "--dark-cta": palettes.dark.stops[0], "--dark-cta-hover": palettes.dark.stops[1],
  "--light-ground": palettes.light.bg, "--light-cta": palettes.light.stops[0], "--light-cta-hover": palettes.light.stops[1],
} as CSSProperties;

// Dark unless the visitor chose light here before. Runs before the first paint.
const rememberMode = `try{if(localStorage.getItem("${MODE_KEY}")==="light")document.currentScript.parentElement.dataset.mode="light"}catch(e){}`;

/** The landing look (.landing in globals.css), shared by the landing page and the 404 page. */
export function LandingFrame({ children }: { children: ReactNode }) {
  return (
    <div id="landing" className="landing relative isolate flex min-h-dvh flex-col overflow-x-clip" data-mode="dark" style={colours} suppressHydrationWarning>
      <InlineScript code={rememberMode} />
      {children}
    </div>
  );
}
