import { describe, expect, it } from "vitest";
import { renderEmail, renderLinkEmail, renderLookupCodeEmail, renderStudioDigestEmail, type BookingEmailData } from "@/lib/email/templates";
import { formatMoney } from "@/lib/money";

const data: BookingEmailData = {
  studioName: "AKANMUSIK", reference: "AB12CD34", room: "Cabine A", whenLabel: "samedi 16 janvier, 10:00–13:00",
  depositMinor: 13_500, totalMinor: 45_000, currency: "XOF", guestName: "Kader Touré", guestPhone: "+2250707070707",
  instructions: [{ method: "wave", number: "+2250700000000" }, { method: "orange_money", number: "+2250500000000", holder: "A. Koné" }],
  deadlineLabel: "21:00", dashboardUrl: "https://app.example.com/d/demo-abidjan/acomptes",
};

describe("renderEmail", () => {
  it("deposit instructions carry the studio, reference, amount, numbers and deadline", () => {
    const e = renderEmail("deposit_instructions", data, "fr");
    expect(e.subject).toContain("AKANMUSIK");
    expect(e.subject).toContain("AB12CD34");
    expect(e.text).toContain(formatMoney(13_500, "XOF", "fr"));
    expect(e.text).toContain("+2250700000000");
    expect(e.text).toContain("+2250500000000");
    expect(e.text).toContain("21:00");
    expect(e.html).toContain("Orange Money");
  });

  it("escapes what guests and owners typed", () => {
    const e = renderEmail("deposit_pending", { ...data, guestName: "<b>x</b>" }, "fr");
    expect(e.html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(e.html).not.toContain("<b>x</b>");
  });

  it("the studio notice links to the deposits queue", () => {
    const e = renderEmail("deposit_pending", data, "fr");
    expect(e.text).toContain("https://app.example.com/d/demo-abidjan/acomptes");
    expect(e.text).toContain("+2250707070707");
  });

  it("request mode tells the guest the studio still has to accept", () => {
    const request = renderEmail("request_received", data, "fr");
    const confirmed = renderEmail("booking_confirmed", data, "fr");
    expect(request.text).toMatch(/valid/i);
    expect(confirmed.text).not.toMatch(/valid/i);
    expect(confirmed.subject).toContain("confirmée");
  });

  it("speaks English for English studios", () => {
    expect(renderEmail("booking_confirmed", data, "en").subject).toMatch(/confirmed/i);
  });

  it("a declined request states the reason and the refund", () => {
    const e = renderEmail("request_declined", { ...data, refundMinor: 6000, reason: "Studio fermé" }, "fr");
    expect(e.subject).toContain("demande non retenue");
    expect(e.text).toContain(formatMoney(6000, "XOF", "fr"));
    expect(e.text).toContain("Studio fermé");
  });

  it("a cancellation with no deposit paid promises no refund", () => {
    const e = renderEmail("booking_cancelled", data, "fr");
    expect(e.subject).toContain("séance annulée");
    expect(e.text).not.toContain("remboursé");
  });

  it("escapes the staff reason", () => {
    const e = renderEmail("booking_cancelled", { ...data, reason: "<b>x</b>" }, "fr");
    expect(e.html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(e.html).not.toContain("<b>x</b>");
  });

  it("cancellation subject in English", () => {
    expect(renderEmail("booking_cancelled", data, "en").subject).toMatch(/cancelled/i);
  });

  it("a guest cancellation states the refund, or that the deposit is kept", () => {
    const refunded = renderEmail("client_cancel_confirmed", { ...data, refundMinor: 3000 }, "fr");
    expect(refunded.text).toContain(formatMoney(3000, "XOF", "fr"));
    const kept = renderEmail("client_cancel_confirmed", { ...data, refundMinor: 0 }, "fr");
    expect(kept.text).toContain("n'est pas remboursé");
  });

  it("the studio notice of a guest cancellation names the guest and links to refunds", () => {
    const url = "https://app.example.com/d/demo-abidjan/remboursements";
    const e = renderEmail("client_cancelled", { ...data, refundMinor: 3000, dashboardUrl: url }, "fr");
    expect(e.text).toContain("+2250707070707");
    expect(e.text).toContain(url);
    expect(e.text).toContain(formatMoney(3000, "XOF", "fr"));
  });

  it("guest cancellation subjects in English", () => {
    expect(renderEmail("client_cancel_confirmed", data, "en").subject).toMatch(/cancel/i);
    expect(renderEmail("client_cancelled", data, "en").subject).toMatch(/cancel/i);
  });
});

describe("renderLookupCodeEmail", () => {
  it("shows the code in subject and body and escapes the studio name", () => {
    const e = renderLookupCodeEmail({ studioName: "<i>AKAN</i>", code: "482913" }, "fr");
    expect(e.subject).toContain("482913");
    expect(e.text).toContain("482913");
    expect(e.text).toContain("10 minutes");
    expect(e.html).toContain("&lt;i&gt;AKAN&lt;/i&gt;");
    expect(e.html).not.toContain("<i>AKAN</i>");
  });
});

describe("reminders and expiry (week 4C)", () => {
  it("24 h reminder, fr and en", () => {
    const fr = renderEmail("booking_reminder", data, "fr");
    expect(fr.subject).toBe("Rappel : votre session demain chez AKANMUSIK");
    expect(fr.text).toContain("Votre session commence dans 24 h.");
    expect(fr.text).toContain("AB12CD34");
    expect(renderEmail("booking_reminder", data, "en").subject).toBe("Reminder: your session tomorrow at AKANMUSIK");
  });
  it("2 h reminder", () => {
    const e = renderEmail("booking_reminder_2h", data, "fr");
    expect(e.subject).toBe("Votre session commence dans 2 h");
    expect(e.text).toContain("Cabine A");
  });
  it("shows the studio address only when set", () => {
    expect(renderEmail("booking_reminder", { ...data, address: "Rue 12, Cocody" }, "fr").text).toContain("Adresse: Rue 12, Cocody");
    expect(renderEmail("booking_reminder", data, "fr").text).not.toContain("Adresse");
  });
  it("expired request, with the refund line when something was paid", () => {
    const e = renderEmail("request_expired", { ...data, refundMinor: 13_500 }, "fr");
    expect(e.subject).toBe("Votre demande n'a pas pu être confirmée");
    expect(e.text).toContain("Le studio n'a pas répondu à temps, votre demande est annulée.");
    expect(e.text).toContain(formatMoney(13_500, "XOF", "fr"));
    expect(renderEmail("request_expired", data, "fr").text).not.toContain("remboursé");
  });
});

describe("renderStudioDigestEmail", () => {
  const rows = [
    { time: "10:00–13:00", room: "Cabine A", guest: "A & B", phone: "+2250707070707", pending: false },
    { time: "15:00–17:00", room: "Cabine B", guest: "Kader", phone: null, pending: true },
  ];
  it("lists tomorrow's sessions and marks requests", () => {
    const e = renderStudioDigestEmail({ studioName: "AKANMUSIK", dayLabel: "samedi 16 janvier", rows,
      dashboardUrl: "https://app.example.com/d/demo-abidjan?date=2027-01-16" }, "fr");
    expect(e.subject).toBe("Demain, 2 sessions — AKANMUSIK");
    expect(e.text).toContain("10:00–13:00");
    expect(e.text).toContain("15:00–17:00");
    expect(e.text).toContain("À valider");
    expect(e.html).toContain("A &amp; B");
    expect(e.text).toContain("https://app.example.com/d/demo-abidjan?date=2027-01-16");
  });
  it("singular for one session, en", () => {
    expect(renderStudioDigestEmail({ studioName: "S", dayLabel: "x", rows: rows.slice(0, 1), dashboardUrl: "u" }, "fr").subject)
      .toBe("Demain, 1 session — S");
    expect(renderStudioDigestEmail({ studioName: "S", dayLabel: "x", rows, dashboardUrl: "u" }, "en").subject)
      .toBe("Tomorrow, 2 sessions — S");
  });
});

describe("card refunds", () => {
  const card = { ...data, currency: "EUR" as const, refundMinor: 1200, paidByCard: true };
  it.each(["request_declined", "booking_cancelled", "request_expired", "client_cancel_confirmed"] as const)(
    "%s says the money goes back to the card", (kind) => {
      const e = renderEmail(kind, card, "fr");
      expect(e.text).toContain("vous est remboursé sur votre carte, en général sous 5 à 10 jours");
      expect(e.text).not.toContain("par le studio");
      expect(renderEmail(kind, { ...card, paidByCard: false }, "fr").text).toContain("vous sera remboursé par le studio");
    });
  it("the studio's notice asks for nothing", () => {
    const e = renderEmail("client_cancelled", card, "fr");
    expect(e.text).toContain("Acompte remboursé automatiquement par carte");
    expect(e.html).not.toContain("Voir les remboursements");
    expect(e.text).not.toContain("https://");
    const manual = renderEmail("client_cancelled", { ...card, paidByCard: false }, "fr");
    expect(manual.text).toContain("Acompte à rembourser");
    expect(manual.html).toContain("Voir les remboursements");
  });
  it("promises nothing when nothing is refunded", () => {
    expect(renderEmail("client_cancel_confirmed", { ...card, refundMinor: 0 }, "fr").text).not.toContain("carte");
  });
});

describe("renderLinkEmail", () => {
  it("carries the link and escapes what people typed", () => {
    const e = renderLinkEmail({ heading: "Studio <b>X</b>", subject: "Invitation", intro: "Rejoignez Studio <b>X</b>", cta: "Accepter", url: "https://app.test/invitation/a?b=1&c=2", outro: "Fin" });
    expect(e.subject).toBe("Invitation");
    expect(e.html).not.toContain("<b>X</b>");
    expect(e.html).toContain("Studio &lt;b&gt;X&lt;/b&gt;");
    expect(e.html).toContain('href="https://app.test/invitation/a?b=1&amp;c=2"');
    expect(e.text).toContain("https://app.test/invitation/a?b=1&c=2");
  });
});
