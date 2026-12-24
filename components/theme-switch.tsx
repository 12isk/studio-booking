"use client";
import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { pickTheme } from "@/lib/app-theme";
import { fade } from "@/lib/fade";
import { fr } from "@/lib/i18n/fr";
import { MODE_EVENT, MODE_KEY, type Mode } from "@/lib/wave/palettes";

const DEVICE = "(prefers-color-scheme: dark)";
const root = () => document.documentElement;
const current = (): Mode => (root().dataset.theme === "dark" ? "dark" : "light");
function apply(theme: Mode) {
  root().dataset.theme = theme;
  window.dispatchEvent(new CustomEvent<Mode>(MODE_EVENT, { detail: theme }));
}
function subscribe(cb: () => void) {
  // The device can change by itself, at sunset for example.
  const device = window.matchMedia(DEVICE);
  const onDevice = () => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(MODE_KEY); } catch { /* storage blocked: follow the device */ }
    fade(() => apply(pickTheme(saved, device.matches)));
  };
  window.addEventListener(MODE_EVENT, cb);
  device.addEventListener("change", onDevice);
  return () => {
    window.removeEventListener(MODE_EVENT, cb);
    device.removeEventListener("change", onDevice);
  };
}

export function ThemeSwitch() {
  const theme = useSyncExternalStore(subscribe, current, () => "light" as Mode);

  // The page's scrollbar, and what shows past its ends. Undone on leaving: studios' pages have no dark mode.
  useEffect(() => {
    if (theme !== "dark") return;
    const { style } = root();
    style.colorScheme = "dark";
    style.backgroundColor = "#0e0e0f";
    return () => {
      style.colorScheme = "";
      style.backgroundColor = "";
    };
  }, [theme]);

  return (
    <button
      type="button" role="switch" aria-checked={theme === "dark"} aria-label={fr.shell.darkMode} title={fr.shell.darkMode}
      onClick={() => {
        const next = theme === "dark" ? "light" : "dark";
        fade(() => apply(next));
        try { localStorage.setItem(MODE_KEY, next); } catch { /* not remembered, still switched */ }
      }}
      className="flex size-8 max-md:size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition-colors duration-150 ease-studio hover:bg-hover hover:text-ink"
    >
      {/* Both are rendered and CSS shows one, so the icon is right before the script loads. */}
      <Moon size={16} strokeWidth={1.5} aria-hidden="true" className="[html[data-theme=dark]_&]:hidden" />
      <Sun size={16} strokeWidth={1.5} aria-hidden="true" className="hidden [html[data-theme=dark]_&]:block" />
    </button>
  );
}
