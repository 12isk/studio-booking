import "server-only";
import { cookies, headers } from "next/headers";
import { normalizeHost, PREVIEW_COOKIE, studioHostFor, studioOrigin } from "@/lib/host";

/** The studio host of the current request, for server actions: the Host header, or on a Vercel preview the studio
 *  picked with `?studio=` (kept in a cookie by proxy.ts). */
export async function requestStudioHost(): Promise<string> {
  const host = normalizeHost((await headers()).get("host"));
  const slug = (await cookies()).get(PREVIEW_COOKIE)?.value ?? null;
  return studioHostFor(host, slug, process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost");
}

/** The public origin of the current request's studio, for links a guest comes back to (Stripe's return URL). */
export async function requestStudioOrigin(): Promise<string> {
  return studioOrigin(await requestStudioHost(), (await headers()).get("host") ?? "");
}
