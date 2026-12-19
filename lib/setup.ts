import "server-only";
import type { Setup } from "@/lib/onboarding";
import { activeAccount } from "@/lib/payments";
import { stripeMode } from "@/lib/payments/stripe-client";
import type { PaymentAccount } from "@/lib/payments/types";
import { createSessionClient } from "@/lib/supabase/server";

/** What the studio has so far, read with the owner's session. */
export async function loadSetup(studioId: string): Promise<Setup> {
  const supabase = await createSessionClient();
  const count = { count: "exact", head: true } as const;
  const [rooms, offerings, hours, accounts] = await Promise.all([
    supabase.from("rooms").select("id", count).eq("studio_id", studioId).eq("is_active", true),
    supabase.from("offerings").select("id", count).eq("studio_id", studioId).eq("is_active", true),
    supabase.from("opening_hours").select("id", count).eq("studio_id", studioId),
    supabase.from("payment_accounts").select("*").eq("studio_id", studioId),
  ]);
  for (const r of [rooms, offerings, hours, accounts]) if (r.error) throw new Error(`setup: ${r.error.message}`);
  return {
    rooms: rooms.count ?? 0, offerings: offerings.count ?? 0, hours: hours.count ?? 0,
    payments: activeAccount((accounts.data ?? []) as PaymentAccount[], stripeMode()) !== null,
  };
}
