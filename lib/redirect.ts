// Only same-origin paths. Rejects "//evil.com", "/\\evil.com" and absolute URLs.
export function safeRedirectPath(next: string, origin: string): string {
  if (!next.startsWith("/") || next.includes("\\")) return "/d";
  try {
    const target = new URL(next, origin);
    return target.origin === origin ? target.pathname + target.search : "/d";
  } catch {
    return "/d";
  }
}
