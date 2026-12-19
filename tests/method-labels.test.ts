import { expect, it } from "vitest";
import { fr } from "@/lib/i18n/fr";
import { en } from "@/lib/i18n/en";

// settle.ts stores "card" as the payment method; the dashboard prints booking.methods[method].
it("names a card payment in both languages", () => {
  expect(fr.booking.methods).toHaveProperty("card", "Carte bancaire");
  expect(en.booking.methods).toHaveProperty("card", "Card");
});
