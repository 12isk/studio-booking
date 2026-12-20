// Only same-origin paths. Rejects "//evil.com", "/\\evil.com" and absolute URLs, also when they only appear once the
// path is normalised ("/.//evil.com" becomes "//evil.com").
export function safeRedirectPath(next: string, origin: string): string {
  if (!next.startsWith("/") || next.includes("\\")) return "/d";
  try {
    const target = new URL(next, origin);
    return target.origin === origin && !target.pathname.startsWith("//") ? target.pathname + target.search : "/d";
  } catch {
    return "/d";
  }
}
