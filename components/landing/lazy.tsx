"use client";
import dynamic from "next/dynamic";

// Next sends the root 404 page's client code with every page of the app, the studios' included. These wrappers
// keep that to a few lines: the wave and the switch are fetched only when the 404 page is really shown.
export const LazyWave = dynamic(() => import("./wave").then((m) => m.Wave), { ssr: false });
export const LazyModeSwitch = dynamic(() => import("./mode-switch").then((m) => m.ModeSwitch), {
  ssr: false, loading: () => <span className="h-11 w-16 shrink-0" />,
});
