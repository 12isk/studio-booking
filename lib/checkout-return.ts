export type ReturnView = "confirmed" | "requested" | "resume" | "checking" | "expired" | "refunded" | "closed";

/** Pure: what the guest sees when they come back from Stripe's page, paid or not. */
export function returnView(
  b: { status: string; holdExpiresAt: string | null; session: "open" | "complete" | "expired" }, now: Date,
): ReturnView {
  switch (b.status) {
    case "confirmed": case "completed": return "confirmed";
    case "pending_approval": return "requested";
    case "hold":
      if (b.session === "complete") return "checking";
      return b.session === "open" && b.holdExpiresAt && new Date(b.holdExpiresAt) > now ? "resume" : "expired";
    case "expired": return b.session === "complete" ? "refunded" : "expired";
    default: return "closed";
  }
}
