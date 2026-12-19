import { createSessionClient } from "@/lib/supabase/server";
import { ManualInstructions } from "@/lib/payments/manual";
import { DEFAULT_MANUAL_HOLD_MINUTES } from "@/lib/payments";
import { connectState } from "@/lib/payments/stripe-account";
import { stripeMode } from "@/lib/payments/stripe-client";
import { fr } from "@/lib/i18n/fr";
import { PaymentForm } from "./form";
import { StripeCard } from "./stripe-card";

const t = fr.payment;

/** How the studio is paid: card through its Stripe account where that exists, then transfers. Owner only.
 *  Shared by the settings page and the setup. `failed`: back from Stripe with an error. */
export async function PaymentEditor({ studio, failed }: { studio: { id: string; slug: string; country: string; currency: string }; failed: boolean }) {
  const { data: accounts } = await (await createSessionClient()).from("payment_accounts")
    .select("provider, manual_instructions, hold_minutes, charges_enabled, stripe_livemode").eq("studio_id", studio.id);
  const account = accounts?.find((a) => a.provider === "manual");
  const card = connectState(studio, accounts?.find((a) => a.provider === "stripe") ?? null, stripeMode());
  const instructions = ManualInstructions.safeParse(account?.manual_instructions);
  return (
    <>
      {card !== "hidden" && <StripeCard slug={studio.slug} state={card} failed={failed} />}
      <p className="mb-8 max-w-prose text-[14px] text-ink-2">{t.intro}{card === "active" && ` ${t.card.manualNote}`}</p>
      <PaymentForm slug={studio.slug} initial={instructions.success ? instructions.data : []} holdMinutes={account?.hold_minutes ?? DEFAULT_MANUAL_HOLD_MINUTES} />
    </>
  );
}
