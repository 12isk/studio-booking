"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";

const Done = z.object({
  refundId: z.uuid(),
  reference: z.string().trim().max(80).optional(),
});

const back = (slug: string, result: string) => redirect(`/d/${slug}/remboursements?result=${result}`);

// mark_refund_done() checks membership and that the refund is still open; anything else is 'not_allowed'.
export async function markRefundDone(slug: string, form: FormData) {
  await getStudioContext(slug);
  const parsed = Done.safeParse({ refundId: form.get("refundId"), reference: form.get("reference") || undefined });
  if (!parsed.success) back(slug, "invalid");
  const { refundId, reference } = parsed.data!;
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("mark_refund_done", { p_refund: refundId, p_reference: reference ?? null });
  if (error) {
    console.error("mark_refund_done", error);
    back(slug, error.message.includes("not_allowed") ? "not_allowed" : "failed");
  }
  revalidatePath(`/d/${slug}`, "layout");
  back(slug, "done");
}
