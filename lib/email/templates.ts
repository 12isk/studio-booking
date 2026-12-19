import { getDictionary, type Locale } from "@/lib/i18n";
import { fill } from "@/lib/i18n/fill";
import { formatMoney, type Currency } from "@/lib/money";
import type { ManualInstruction } from "@/lib/payments/manual";

export type EmailKind =
  | "deposit_instructions" | "deposit_pending" | "booking_confirmed" | "request_received"
  | "request_declined" | "booking_cancelled" | "client_cancel_confirmed" | "client_cancelled"
  | "booking_reminder" | "booking_reminder_2h" | "request_expired"
  | "booking_paid" | "request_paid" | "late_payment";

export type BookingEmailData = {
  studioName: string;
  reference: string;
  room: string;
  whenLabel: string;
  depositMinor: number;
  totalMinor: number;
  currency: Currency;
  guestName: string;
  guestPhone: string | null;
  instructions?: ManualInstruction[];
  deadlineLabel?: string;
  dashboardUrl?: string;
  /** Deposit the studio will send back (declined or cancelled bookings). */
  refundMinor?: number;
  /** The deposit was paid by card, so the refund goes out by itself. */
  paidByCard?: boolean;
  /** Reason staff typed when declining or cancelling. */
  reason?: string;
  /** Studio address, shown in reminders when set. */
  address?: string | null;
};

export type RenderedEmail = { subject: string; html: string; text: string };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Pure: subject, HTML and plain text for one booking email, in the studio's language. */
export function renderEmail(kind: EmailKind, data: BookingEmailData, locale: Locale): RenderedEmail {
  const dict = getDictionary(locale);
  const t = dict.email;
  const money = (m: number) => formatMoney(m, data.currency, locale);
  const vars = {
    studio: data.studioName, reference: data.reference, deadline: data.deadlineLabel ?? "",
    refund: money(data.refundMinor ?? 0),
  };

  const rows: [string, string][] = [
    [t.reference, data.reference],
    [t.session, data.whenLabel],
    [t.room, data.room],
    [t.deposit, money(data.depositMinor)],
    [t.total, money(data.totalMinor)],
  ];
  if (["deposit_pending", "client_cancelled", "booking_paid", "request_paid"].includes(kind)) rows.unshift([t.guest, data.guestPhone ? `${data.guestName} · ${data.guestPhone}` : data.guestName]);
  if ((kind === "booking_reminder" || kind === "booking_reminder_2h") && data.address) rows.push([t.address, data.address]);
  const closing = kind === "request_declined" || kind === "booking_cancelled" || kind === "request_expired";
  if (closing && data.reason) rows.push([t.reasonLabel, data.reason]);

  const pay = (data.instructions ?? []).map((m) => ({
    label: dict.booking.methods[m.method],
    value: m.number + (m.holder ? ` (${m.holder})` : ""),
  }));

  const refundLine = data.paidByCard ? t.refundLineCard : t.refundLine;
  let subject: string;
  let intro: string;
  let outro: string | null = null;
  let link: string | null = null;
  let cta = t.pendingCta;
  switch (kind) {
    case "deposit_instructions":
      subject = fill(t.instructionsSubject, vars); intro = fill(t.instructionsIntro, vars); outro = fill(t.instructionsOutro, vars); break;
    case "deposit_pending":
      subject = fill(t.pendingSubject, vars); intro = fill(t.pendingIntro, vars); link = data.dashboardUrl ?? null; break;
    case "booking_confirmed":
      subject = fill(t.confirmedSubject, vars); intro = data.depositMinor > 0 ? t.confirmedIntro : t.confirmedNoDepositIntro;
      outro = t.balance; break;
    case "request_received":
      subject = fill(t.requestSubject, vars); intro = t.requestIntro; outro = t.balance; break;
    case "request_declined":
      subject = fill(t.declinedSubject, vars); intro = t.declinedIntro; break;
    case "booking_cancelled":
      subject = fill(t.cancelledSubject, vars); intro = t.cancelledIntro; break;
    case "client_cancel_confirmed":
      subject = fill(t.clientCancelSubject, vars); intro = t.clientCancelIntro;
      outro = (data.refundMinor ?? 0) > 0 ? fill(refundLine, vars) : t.depositKept; break;
    case "client_cancelled":
      subject = fill(t.clientCancelledSubject, vars); intro = t.clientCancelledIntro;
      outro = (data.refundMinor ?? 0) > 0 ? fill(data.paidByCard ? t.refundDueCard : t.refundDue, vars) : t.depositKeptStudio;
      link = data.paidByCard ? null : data.dashboardUrl ?? null; cta = t.refundsCta; break;
    case "booking_reminder":
      subject = fill(t.reminderSubject, vars); intro = t.reminderIntro; outro = t.balance; break;
    case "booking_reminder_2h":
      subject = fill(t.reminder2hSubject, vars); intro = t.reminder2hIntro; outro = t.balance; break;
    case "request_expired":
      subject = fill(t.expiredSubject, vars); intro = t.expiredIntro; break;
    case "booking_paid":
      subject = fill(t.bookingPaidSubject, vars); intro = t.bookingPaidIntro; link = data.dashboardUrl ?? null; cta = t.bookingCta; break;
    case "request_paid":
      subject = fill(t.requestPaidSubject, vars); intro = t.requestPaidIntro; link = data.dashboardUrl ?? null; cta = t.requestCta; break;
    case "late_payment":
      subject = fill(t.latePaymentSubject, vars); intro = t.latePaymentIntro; outro = fill(t.refundLineCard, vars); break;
  }
  if (closing && (data.refundMinor ?? 0) > 0) outro = fill(refundLine, vars);
  const showPay = kind === "deposit_instructions" && pay.length > 0;

  const text = [
    data.studioName, "", intro, "",
    ...(showPay ? [...pay.map((p) => `${p.label}: ${p.value}`), ""] : []),
    ...rows.map(([k, v]) => `${k}: ${v}`),
    ...(link ? ["", link] : []),
    ...(outro ? ["", outro] : []),
  ].join("\n");

  const td = "padding:6px 0;font-size:14px;";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f2ee;font-family:Helvetica,Arial,sans-serif;color:#171717">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 24px;font-size:14px;color:#6b6b6b">${esc(data.studioName)}</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">${esc(intro)}</p>
${showPay ? `<div style="margin:0 0 20px;padding:12px 16px;background:#ffffff;border:1px solid #e4e1db;border-radius:12px">${pay
    .map((p) => `<p style="margin:6px 0;font-size:14px">${esc(p.label)}<br><strong style="font-family:Menlo,monospace;font-size:18px">${esc(p.value)}</strong></p>`)
    .join("")}</div>` : ""}
<table style="width:100%;border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="${td}color:#6b6b6b">${esc(k)}</td><td style="${td}text-align:right">${esc(v)}</td></tr>`)
    .join("")}</table>
${link ? `<p style="margin:24px 0 0"><a href="${esc(link)}" style="display:inline-block;padding:12px 20px;background:#111111;color:#ffffff;border-radius:999px;text-decoration:none;font-size:14px">${esc(cta)}</a></p>` : ""}
${outro ? `<p style="margin:24px 0 0;font-size:14px;color:#6b6b6b;line-height:1.5">${esc(outro)}</p>` : ""}
</div></body></html>`;

  return { subject, html, text };
}

/** Pure: the 6-digit code a guest asked for on /mes-reservations. */
export function renderLookupCodeEmail(data: { studioName: string; code: string }, locale: Locale): RenderedEmail {
  const t = getDictionary(locale).email;
  const vars = { studio: data.studioName, code: data.code };
  const subject = fill(t.codeSubject, vars);
  const intro = fill(t.codeIntro, vars);
  const text = [data.studioName, "", intro, "", data.code, "", t.codeOutro].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f2ee;font-family:Helvetica,Arial,sans-serif;color:#171717">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 24px;font-size:14px;color:#6b6b6b">${esc(data.studioName)}</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">${esc(intro)}</p>
<p style="margin:0 0 20px;font-family:Menlo,monospace;font-size:32px;letter-spacing:6px">${esc(data.code)}</p>
<p style="margin:0;font-size:14px;color:#6b6b6b;line-height:1.5">${esc(t.codeOutro)}</p>
</div></body></html>`;
  return { subject, html, text };
}

export type DigestRow = { time: string; room: string; guest: string; phone: string | null; pending: boolean };

/** Pure: the studio's evening email listing tomorrow's sessions. */
export function renderStudioDigestEmail(
  d: { studioName: string; dayLabel: string; rows: DigestRow[]; dashboardUrl: string }, locale: Locale,
): RenderedEmail {
  const t = getDictionary(locale).email;
  const n = d.rows.length;
  const subject = fill(n === 1 ? t.digestSubjectOne : t.digestSubjectMany, { studio: d.studioName, n: String(n) });
  const intro = fill(t.digestIntro, { day: d.dayLabel });
  const line = (r: DigestRow) =>
    [r.time, r.room, r.guest, ...(r.phone ? [r.phone] : []), ...(r.pending ? [t.digestPending] : [])].join(" · ");
  const text = [d.studioName, "", intro, "", ...d.rows.map(line), "", d.dashboardUrl].join("\n");
  const td = "padding:6px 0;font-size:14px;";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f2ee;font-family:Helvetica,Arial,sans-serif;color:#171717">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 24px;font-size:14px;color:#6b6b6b">${esc(d.studioName)}</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">${esc(intro)}</p>
<table style="width:100%;border-collapse:collapse">${d.rows
    .map((r) => `<tr><td style="${td}font-family:Menlo,monospace;white-space:nowrap;padding-right:12px">${esc(r.time)}</td><td style="${td}">${esc(r.room)} · ${esc(r.guest)}${r.phone ? ` · ${esc(r.phone)}` : ""}${r.pending ? ` <strong style="color:#b93d14">${esc(t.digestPending)}</strong>` : ""}</td></tr>`)
    .join("")}</table>
<p style="margin:24px 0 0"><a href="${esc(d.dashboardUrl)}" style="display:inline-block;padding:12px 20px;background:#111111;color:#ffffff;border-radius:999px;text-decoration:none;font-size:14px">${esc(t.digestCta)}</a></p>
</div></body></html>`;
  return { subject, html, text };
}

export type RefundAlertRow = { reference: string; amount: string; guest: string | null };

/** Pure: refunds a studio still has to make, for the studio (48 h) or the platform (7 days). */
export function renderRefundAlertEmail(
  d: { audience: "studio" | "admin"; studioName: string; rows: RefundAlertRow[]; dashboardUrl: string }, locale: Locale,
): RenderedEmail {
  const t = getDictionary(locale).email;
  const studio = d.audience === "studio";
  const n = d.rows.length;
  const vars = { studio: d.studioName, n: String(n) };
  const subject = fill(studio ? (n === 1 ? t.refundAlertSubjectOne : t.refundAlertSubjectMany) : t.refundAlertAdminSubject, vars);
  const intro = fill(studio ? t.refundAlertIntro : t.refundAlertAdminIntro, vars);
  const who = (r: RefundAlertRow) => [r.reference, ...(r.guest ? [r.guest] : [])].join(" · ");
  // The platform admin can't open a studio's dashboard, so only the studio gets the button.
  const text = [d.studioName, "", intro, "", ...d.rows.map((r) => `${who(r)}: ${r.amount}`), ...(studio ? ["", d.dashboardUrl] : [])].join("\n");
  const td = "padding:6px 0;font-size:14px;";
  const html = `<!doctype html><html><body style="margin:0;background:#f4f2ee;font-family:Helvetica,Arial,sans-serif;color:#171717">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 24px;font-size:14px;color:#6b6b6b">${esc(d.studioName)}</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">${esc(intro)}</p>
<table style="width:100%;border-collapse:collapse">${d.rows
    .map((r) => `<tr><td style="${td}">${esc(who(r))}</td><td style="${td}text-align:right;font-family:Menlo,monospace">${esc(r.amount)}</td></tr>`)
    .join("")}</table>
${studio ? `<p style="margin:24px 0 0"><a href="${esc(d.dashboardUrl)}" style="display:inline-block;padding:12px 20px;background:#111111;color:#ffffff;border-radius:999px;text-decoration:none;font-size:14px">${esc(t.refundsCta)}</a></p>` : ""}
</div></body></html>`;
  return { subject, html, text };
}

/** Pure: a short email around one link (sign-up, staff invitation, setup reminder). */
export function renderLinkEmail(
  d: { heading: string; subject: string; intro: string; cta: string; url: string; outro: string },
): RenderedEmail {
  const text = [d.heading, "", d.intro, "", d.url, "", d.outro].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f2ee;font-family:Helvetica,Arial,sans-serif;color:#171717">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 24px;font-size:14px;color:#6b6b6b">${esc(d.heading)}</p>
<p style="margin:0 0 20px;font-size:16px;line-height:1.5">${esc(d.intro)}</p>
<p style="margin:24px 0 0"><a href="${esc(d.url)}" style="display:inline-block;padding:12px 20px;background:#111111;color:#ffffff;border-radius:999px;text-decoration:none;font-size:14px">${esc(d.cta)}</a></p>
<p style="margin:24px 0 0;font-size:14px;color:#6b6b6b;line-height:1.5">${esc(d.outro)}</p>
</div></body></html>`;
  return { subject: d.subject, html, text };
}
