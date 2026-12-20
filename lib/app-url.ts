// Canonical app origin for links in emails. Never derived from request headers.
export function appUrl(): string {
  const url = process.env.NEXT_PUBLIC_APP_URL;
  if (url) return url.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw new Error("Missing env var NEXT_PUBLIC_APP_URL");
  return "http://localhost:3000";
}
