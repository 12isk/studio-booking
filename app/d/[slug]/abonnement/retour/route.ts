import { NextResponse, type NextRequest } from "next/server";
import { getStudioContext } from "@/lib/dashboard";
import { syncReturn } from "@/lib/payments/stripe-billing";
import { createAdminClient } from "@/lib/supabase/admin";

// Where Stripe sends the owner back: after paying (`session_id`), or from the page where they manage their card.
export async function GET(request: NextRequest, { params }: RouteContext<"/d/[slug]/abonnement/retour">) {
  const { slug } = await params;
  const { role, studio } = await getStudioContext(slug);
  if (role === "owner") {
    try {
      await syncReturn(createAdminClient(), studio.id, request.nextUrl.searchParams.get("session_id"));
    } catch (e) {
      console.error("subscription return", e); // the webhook will do it
    }
  }
  return NextResponse.redirect(new URL(`/d/${slug}/abonnement`, request.nextUrl.origin));
}
