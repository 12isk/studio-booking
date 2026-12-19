/** Replaces {name} placeholders in a copy string. Unknown ones stay as they are. */
export const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
