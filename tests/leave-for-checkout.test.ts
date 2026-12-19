import { expect, it } from "vitest";
import { leaveForCheckout } from "@/lib/checkout-return";

it("puts the return page in the history before leaving, so the phone's Back button finds the held slot", () => {
  const steps: unknown[][] = [];
  leaveForCheckout({
    history: { replaceState: (...a: unknown[]) => { steps.push(["replace", ...a]); } },
    location: { assign: (u: string | URL) => { steps.push(["assign", u]); } },
  }, "/reserver/retour?resa=b1", "https://checkout.stripe.com/c/1");
  expect(steps).toEqual([["replace", null, "", "/reserver/retour?resa=b1"], ["assign", "https://checkout.stripe.com/c/1"]]);
});
