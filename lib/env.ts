// Public env values are inlined at build time; server-only ones are read where used.
export const env = {
  supabaseUrl: required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseKey: required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  // Root domain without port, e.g. "example.app". "localhost" in development.
  rootDomain: process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost",
};

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing env var ${name}`);
  return value;
}

// Canonical app origin for links in emails. Never derived from request headers.
export function appUrl(): string {
  const url = process.env.NEXT_PUBLIC_APP_URL;
  if (url) return url.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw new Error("Missing env var NEXT_PUBLIC_APP_URL");
  return "http://localhost:3000";
}

/** A studio's public address. In development it keeps the app's port. */
export function studioUrl(slug: string): string {
  const app = new URL(appUrl());
  return `${app.protocol}//${slug}.${env.rootDomain}${app.port ? `:${app.port}` : ""}`;
}
