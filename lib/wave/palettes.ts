// The landing page's colours, quiet to loud. This is the only place to change them.
export type Mode = "dark" | "light";

export const palettes: Record<Mode, { stops: [string, string, string, string]; bg: string }> = {
  dark: { stops: ["#12dcff", "#3dffa2", "#ffe83d", "#ff3d9a"], bg: "#0b0b0c" },
  light: { stops: ["#ff2e88", "#ff4b1f", "#ff8200", "#f7a600"], bg: "#f5f3ef" },
};

export const MODE_KEY = "sb-landing-mode";
export const MODE_EVENT = "landing:mode";
