import { NextResponse, type NextRequest } from "next/server";
import { getStudioContext } from "@/lib/dashboard";
import { createAdminClient } from "@/lib/supabase/admin";
import { refreshStripeAccount } from "@/lib/payments/stripe-account";
import { openStripeConnect } from "../connect";

// Where Stripe sends the owner after onboarding (`etape=retour`) or when a link is stale (`etape=reprendre`).
export async function GET(request: NextRequest, { params }: RouteContext<"/d/[slug]/paiement/stripe">) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  // A studio still being set up goes back to its setup.
  const page = new URL(ctx.studio.status === "draft" ? `/onboarding/${slug}/paiements` : `/d/${slug}/paiement`, request.nextUrl.origin);
  if (ctx.role !== "owner") return NextResponse.redirect(page);

  try {
    if (request.nextUrl.searchParams.get("etape") === "reprendre") {
      return NextResponse.redirect(await openStripeConnect(ctx));
    }
    const admin = createAdminClient();
    const { data: account } = await admin.from("payment_accounts").select("stripe_account_id")
      .eq("studio_id", ctx.studio.id).eq("provider", "stripe").maybeSingle();
    if (account?.stripe_account_id) await refreshStripeAccount(account.stripe_account_id, admin);
  } catch (e) {
    console.error("stripe onboarding", e);
    page.searchParams.set("stripe", "erreur");
  }
  return NextResponse.redirect(page);
}
