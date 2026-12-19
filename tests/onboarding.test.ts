import { describe, expect, it } from "vitest";
import { STEPS, furthest, isStep, missingFor, nextStep } from "@/lib/onboarding";

describe("steps", () => {
  it("run in order and end at the launch", () => {
    expect(STEPS).toEqual(["studio", "image", "salles", "tarifs", "horaires", "regles", "paiements", "lancer"]);
    expect(nextStep("studio")).toBe("image");
    expect(nextStep("lancer")).toBeNull();
    expect(isStep("salles")).toBe(true);
    expect(isStep("toString")).toBe(false);
  });
  it("resume at the furthest step: going back to fix something never moves it backwards", () => {
    expect(furthest("image", "image")).toBe("salles");
    expect(furthest("regles", "image")).toBe("regles");
    expect(furthest("lancer", "lancer")).toBe("lancer");
  });
});

describe("missingFor", () => {
  const ready = { rooms: 1, offerings: 1, hours: 7, payments: true };
  it("lists what going live still needs", () => {
    expect(missingFor({ rooms: 0, offerings: 0, hours: 0, payments: false })).toEqual(["salles", "tarifs", "horaires", "paiements"]);
    expect(missingFor(ready)).toEqual([]);
    expect(missingFor({ ...ready, payments: false })).toEqual(["paiements"]);
  });
});
