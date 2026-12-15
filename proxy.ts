import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { parseHost, normalizeHost, SLUG_RE } from "@/lib/host";

const ROOT = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";

export async function proxy(request: NextRequest) {
  const host = normalizeHost(request.headers.get("host"));
  const target = parseHost(host, ROOT);
  const url = request.nextUrl.clone();

  // Preview deployments: ?studio=<slug> renders that studio's public site.
  const previewSlug = url.searchParams.get("studio");
  if (target.kind === "app" && previewSlug && SLUG_RE.test(previewSlug) && host.endsWith(".vercel.app")) {
    url.pathname = `/s/${previewSlug}.${ROOT}${url.pathname}`;
    return NextResponse.rewrite(url);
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
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
