import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { normalizeHost, PREVIEW_COOKIE, studioHostFor } from "@/lib/host";
import { loadSlots } from "@/lib/public-booking";

const Query = z.object({
  offering: z.uuid(), room: z.uuid(), date: z.iso.date(),
  minutes: z.coerce.number().int().positive().max(1440).optional(),
});

// GET /api/availability?offering=&room=&date=YYYY-MM-DD[&minutes=] on a studio host.
export async function GET(request: NextRequest) {
  const parsed = Query.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const host = studioHostFor(normalizeHost(request.headers.get("host")), request.cookies.get(PREVIEW_COOKIE)?.value ?? null,
    process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost");
  const { offering, room, date, minutes } = parsed.data;
  const slots = await loadSlots(host, { offeringId: offering, roomId: room, date, minutes });
  if (slots === null) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(
    { slots: slots.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString() })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
