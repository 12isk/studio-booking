import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { parseHost, normalizeHost, PREVIEW_COOKIE, previewSlug } from "@/lib/host";

const ROOT = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";

export async function proxy(request: NextRequest) {
  const host = normalizeHost(request.headers.get("host"));
  const target = parseHost(host, ROOT);
  const url = request.nextUrl.clone();

  // Preview deployments: ?studio=<slug> renders that studio's public site and is kept in a cookie, so links to
  // /reserver and /mes-reservations (and their server actions) stay on it. ?studio=off goes back to the app.
  const preview = target.kind === "app"
    ? previewSlug(host, url.pathname, url.searchParams.get("studio"), request.cookies.get(PREVIEW_COOKIE)?.value ?? null)
    : { slug: null, cookie: "keep" as const };
  if (preview.slug) {
    url.pathname = `/s/${preview.slug}.${ROOT}${url.pathname === "/" ? "" : url.pathname}`;
    const res = NextResponse.rewrite(url);
    if (preview.cookie === "set") res.cookies.set(PREVIEW_COOKIE, preview.slug, { httpOnly: true, sameSite: "lax", secure: true, path: "/" });
    return res;
  }

  if (target.kind !== "app") {
    // Studio site: everything is served from app/s/[host]. Never touches the database here.
    url.pathname = `/s/${host}${url.pathname === "/" ? "" : url.pathname}`;
    return NextResponse.rewrite(url);
  }

  // App host: keep the Supabase auth session fresh (dashboard, onboarding, admin).
  if (url.pathname.startsWith("/s/")) return new NextResponse(null, { status: 404 });
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );
  await supabase.auth.getUser();
  if (preview.cookie === "clear") response.cookies.delete(PREVIEW_COOKIE);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|gif|png|jpg|jpeg|webp|ico)$).*)"],
};
