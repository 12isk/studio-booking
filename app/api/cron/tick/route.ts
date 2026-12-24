import { NextResponse } from "next/server";
import { bearerOk } from "@/lib/tick";
import { runTick } from "@/lib/reminders";

// GET|POST /api/cron/tick with `Authorization: Bearer <CRON_SECRET>`: reminders, expired-request emails,
// studio digests, setup reminders, subscriptions, Stripe checkouts and refunds (`?only=stripe` runs just those two). Called by pg_cron/pg_net (app-tick) or Vercel Cron once the app URL exists.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  if (!bearerOk(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const only = new URL(request.url).searchParams.get("only") === "stripe" ? "stripe" : undefined;
  const result = await runTick(new Date(), only);
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}

export const POST = GET;
