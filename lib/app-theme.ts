import { MODE_KEY, type Mode } from "@/lib/wave/palettes";

// Dark mode for the app (dashboard, sign-in, setup). <html data-theme> is the single record; the colours are in
// globals.css and only apply inside `.app`, so studios' public pages stay light. The saved choice is shared with
// the landing page.

/** The visitor's own choice, else what their device uses. */
export const pickTheme = (saved: string | null, deviceDark: boolean): Mode =>
  saved === "dark" || saved === "light" ? saved : deviceDark ? "dark" : "light";

/** pickTheme again, as text: it runs in the root layout before the first paint. */
export const themeScript = `(function(){var s=null;try{s=localStorage.getItem("${MODE_KEY}")}catch(e){}document.documentElement.dataset.theme=s==="dark"||s==="light"?s:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"})()`;
