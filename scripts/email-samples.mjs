// Writes one page with every email the app sends, to look at them side by side, and the two Supabase templates.
//   node scripts/email-samples.mjs <folder>     then serve the folder on http://localhost:8765
//   SAMPLE_TO=you@x (or platform) node scripts/email-samples.mjs - --send
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const out = process.argv[2];
if (!out) throw new Error("Usage: node scripts/email-samples.mjs <folder>");
const root = fileURLToPath(new URL("..", import.meta.url));
const vite = await createServer({ root, configFile: false, logLevel: "error", server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true }, resolve: { alias: { "@": root } } });
const T = await vite.ssrLoadModule("/lib/email/templates.ts");

process.env.NEXT_PUBLIC_APP_URL = "http://localhost:8765";
const booking = {
  studioName: "Akan Music", reference: "K7P2M9QX", room: "Studio A", dateLabel: "samedi 9 janvier", timeLabel: "14:00–18:00",
  depositMinor: 15_000, totalMinor: 50_000, currency: "XOF", guestName: "Awa Koné", guestPhone: "+2250700000000", deadlineLabel: "15:40",
  instructions: [{ method: "wave", number: "+2250700000000" }, { method: "orange_money", number: "+2250500000000", holder: "A. Koné" }],
  dashboardUrl: "https://example.com/d", bookingUrl: "https://example.com/mes-reservations", address: "Cocody, Abidjan", canReply: true, refundMinor: 15_000,
};
const long = {
  ...booking, studioName: "Les Studios d'Enregistrement Professionnels de Saint-Germain-en-Laye", room: "Grande cabine de mixage avec piano à queue et batterie",
  guestName: "Marie-Antoinette de la Rochefoucauld-Doudeauville", deadlineLabel: "dim. 10 janv., 09:30", currency: "EUR", depositMinor: 123_450, totalMinor: 1_234_500,
  address: "128 bis avenue du Maréchal de Lattre de Tassigny, 78100 Saint-Germain-en-Laye", refundMinor: 123_450,
  reason: "Panne de climatisation en cabine. Nous sommes désolés, https://exemple.test/une-adresse-tres-longue-sans-aucun-espace-pour-couper-la-ligne",
};
const kinds = ["deposit_instructions", "booking_confirmed", "request_received", "booking_reminder", "booking_reminder_2h", "request_declined", "booking_cancelled",
  "client_cancel_confirmed", "request_expired", "late_payment", "deposit_pending", "booking_paid", "request_paid", "client_cancelled"];
const rows = [
  { time: "10:00–12:00", guest: "Yao Kouassi", room: "Studio B", phone: "+2250700000000", pending: false },
  { time: "14:00–18:00", guest: "Awa Koné", room: "Studio A", phone: null, pending: false },
  { time: "20:00–23:00", guest: long.guestName, room: "Studio A", phone: "+2250700000000", pending: true },
];
const refunds = { studioName: "Akan Music", dashboardUrl: "https://example.com", rows: [{ reference: "K7P2M9QX", guest: "Awa Koné", amount: "15 000 F CFA" }, { reference: "B2C3D4E5", guest: "Yao", amount: "9 000 F CFA" }] };
const supabase = {
  "mot-de-passe": () => T.renderLinkEmail({
    heading: "Choisissez un nouveau mot de passe", subject: "Choisissez un nouveau mot de passe", cta: "Choisir mon mot de passe", url: "{{ .ConfirmationURL }}",
    intro: "Ouvrez ce lien dans le navigateur où vous l'avez demandé. Il ne fonctionne qu'une fois.",
    outro: "Vous n'avez rien demandé ? Ignorez cet e-mail, votre mot de passe ne change pas.",
  }),
  connexion: () => T.renderLinkEmail({
    heading: "Votre lien de connexion", subject: "Votre lien de connexion", cta: "Me connecter", url: "{{ .ConfirmationURL }}",
    intro: "Ouvrez ce lien dans le navigateur où vous l'avez demandé. Il ne fonctionne qu'une fois.",
    outro: "Vous n'avez rien demandé ? Ignorez cet e-mail.",
  }),
};
const { billingMail } = await vite.ssrLoadModule("/lib/billing-mail.ts");
const bill = (stage, card, currency = "XOF") => billingMail(stage, {
  studio: { name: "Akan Music", slug: "demo", currency, timezone: "Africa/Abidjan" }, priceMinor: currency === "XOF" ? 15_000 : 2_900,
  due: new Date("2027-01-19T00:00:00Z"), card, canReply: true, appUrl: "https://example.com",
}, new Date(stage === 1 ? "2027-01-14" : stage === 3 ? "2027-01-26" : "2027-01-19"));
const mails = [
  ["subscription, 5 days before", bill(1, false)], ["subscription, due", bill(2, false)], ["subscription, card refused", bill(2, true, "EUR")],
  ["subscription, warning", bill(3, false)], ["subscription, closed", bill(4, false)],
  ...kinds.map((k) => [k, T.renderEmail(k, booking, "fr")]),
  ...["deposit_instructions", "booking_cancelled", "booking_paid", "booking_reminder"].map((k) => [`${k}, long`, T.renderEmail(k, long, "fr")]),
  ["booking_confirmed, no deposit", T.renderEmail("booking_confirmed", { ...booking, depositMinor: 0 }, "fr")],
  ["booking_confirmed, all paid", T.renderEmail("booking_confirmed", { ...booking, depositMinor: 50_000 }, "fr")],
  ["booking_confirmed, en", T.renderEmail("booking_confirmed", booking, "en")],
  ["lookup_code", T.renderLookupCodeEmail({ ...booking, code: "482913" }, "fr")],
  ["studio_digest", T.renderStudioDigestEmail({ studioName: "Akan Music", dayLabel: "samedi 9 janvier", rows, dashboardUrl: "https://example.com" }, "fr")],
  ["refund_alert", T.renderRefundAlertEmail({ ...refunds, audience: "studio" }, "fr")],
  ["refund_alert_admin", T.renderRefundAlertEmail({ ...refunds, audience: "admin" }, "fr")],
  ["member link", T.renderLinkEmail({ heading: "Akan Music vous invite", subject: "Akan Music vous invite sur Studio Booking", intro: "Vous pourrez gérer ses réservations.", cta: "Rejoindre le studio", url: "https://example.com", outro: "Ce lien est valable 7 jours." })],
  ...Object.entries(supabase).map(([k, render]) => [`supabase ${k}`, render()]),
];

// --send: mails a few of them to SAMPLE_TO through Resend (key from .env.local), images from the live site.
if (process.argv.includes("--send")) {
  const { readFileSync } = await import("node:fs");
  const env = Object.fromEntries([...readFileSync(`${root}/.env.local`, "utf8").matchAll(/^[ \t]*([A-Z_]+)[ \t]*=[ \t]*["']?([^"'\r\n]*)/gm)].map((m) => [m[1], m[2].trim()]));
  // SAMPLE_TO=platform sends to PLATFORM_EMAIL_ALERT, so the address never has to be typed.
  const wanted = (process.env.SAMPLE_TO ?? "").trim();
  const target = wanted === "platform" ? env.PLATFORM_EMAIL_ALERT : wanted;
  if (!target?.includes("@")) throw new Error("Set SAMPLE_TO to an address, or to platform.");
  process.env.NEXT_PUBLIC_APP_URL = "https://studio.12isk.xyz";
  const picks = [
    ["booking_confirmed", T.renderEmail("booking_confirmed", booking, "fr")],
    ["deposit_instructions", T.renderEmail("deposit_instructions", booking, "fr")],
    ["booking_cancelled", T.renderEmail("booking_cancelled", { ...booking, reason: "Panne de climatisation en cabine." }, "fr")],
    ["request_paid", T.renderEmail("request_paid", booking, "fr")],
    ["lookup_code", T.renderLookupCodeEmail({ ...booking, code: "482913" }, "fr")],
    ["studio_digest", T.renderStudioDigestEmail({ studioName: "Akan Music", dayLabel: "samedi 9 janvier", rows, dashboardUrl: "https://studio.12isk.xyz/d" }, "fr")],
  ];
  for (const [kind, m] of picks) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: `Studio Booking <${env.EMAIL_FROM}>`, to: [target],
        subject: `[Test] ${m.subject}`, html: m.html, text: `Exemple avec des données inventées.\n\n${m.text}` }),
    });
    console.log(kind, res.ok ? "sent" : `not sent ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
  await vite.close();
  process.exit(0);
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
mkdirSync(`${out}/email`, { recursive: true });
for (const f of ["onde.gif", "logo.png"]) copyFileSync(`${root}/public/email/${f}`, `${out}/email/${f}`);
writeFileSync(`${out}/index.html`, `<!doctype html><meta charset="utf-8"><title>E-mails</title><style>body{font:13px sans-serif;margin:16px;display:flex;flex-wrap:wrap;gap:24px}figure{margin:0}iframe{border:0;width:var(--w,375px);height:760px}</style>${mails
  .map(([name, m]) => `<figure><figcaption>${esc(name)}<br>${esc(m.subject)}</figcaption><iframe srcdoc="${esc(m.html)}"></iframe></figure>`).join("")}`);
console.log(`${mails.length} emails, largest ${Math.round(Math.max(...mails.map(([, m]) => Buffer.byteLength(m.html))) / 1000)} KB (Gmail cuts at 102)`);

// Pasted by hand into Supabase > Authentication > Emails, so their images come from the live site.
process.env.NEXT_PUBLIC_APP_URL = "https://studio.12isk.xyz";
mkdirSync(`${root}/docs/supabase-emails`, { recursive: true });
for (const [name, render] of Object.entries(supabase)) {
  const { html } = render();
  if (html.split("{{").length !== 2) throw new Error(`${name}: expected one {{ }} variable`);
  writeFileSync(`${root}/docs/supabase-emails/${name}.html`, `${html}\n`);
}
await vite.close();
