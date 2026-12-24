import { appUrl } from "@/lib/app-url";
import { button, card, code, page, sessions, text, ticket, title, type DigestRow, type Sender, type Ticket } from "@/lib/email/parts";
import { getDictionary, type Locale } from "@/lib/i18n";
import { fill } from "@/lib/i18n/fill";
import { formatMoney, type Currency } from "@/lib/money";
import type { ManualInstruction } from "@/lib/payments/manual";

export type { DigestRow };

export type EmailKind =
  | "deposit_instructions" | "deposit_pending" | "booking_confirmed" | "request_received"
  | "request_declined" | "booking_cancelled" | "client_cancel_confirmed" | "client_cancelled"
  | "booking_reminder" | "booking_reminder_2h" | "request_expired"
  | "booking_paid" | "request_paid" | "late_payment";

/** What guests see of the studio: header and footer. */
type StudioIdentity = {
  studioName: string;
  logoUrl?: string | null;
  address?: string | null;
  /** The studio has a contact email, so a reply reaches someone. */
  canReply?: boolean;
};

export type BookingEmailData = StudioIdentity & {
  reference: string;
  room: string;
  dateLabel: string;
  timeLabel: string;
  depositMinor: number;
  totalMinor: number;
  currency: Currency;
  guestName: string;
  guestPhone: string | null;
  instructions?: ManualInstruction[];
  deadlineLabel?: string;
  dashboardUrl?: string;
  /** Where the guest finds the booking again. */
  bookingUrl?: string;
  /** Deposit the studio will send back (declined or cancelled bookings). */
  refundMinor?: number;
  /** The deposit was paid by card, so the refund goes out by itself. */
  paidByCard?: boolean;
  /** Reason staff typed when declining or cancelling. */
  reason?: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

type Row = [label: string, value: string];
type Block =
  | { ticket: Ticket } | { title: string } | { text: string } | { card: Row[]; mono?: boolean }
  | { sessions: DigestRow[]; pendingLabel: string } | { code: string } | { button: string; url: string };

const isText = (s: string | null | undefined | false): s is string => Boolean(s);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function blockHtml(b: Block, i: number, all: Block[]): string {
  if ("ticket" in b) return ticket(b.ticket);
  if ("title" in b) return title(b.title);
  if ("text" in b) return text(b.text, i > 0 && ("card" in all[i - 1] || "button" in all[i - 1] || "code" in all[i - 1]));
  if ("card" in b) return card(b.card, b.mono);
  if ("sessions" in b) return sessions(b.sessions, b.pendingLabel);
  if ("code" in b) return code(b.code);
  return button(b.button, b.url);
}

function blockText(b: Block, locale: Locale): string {
  const t = getDictionary(locale).email;
  const lines = (rows: Row[]) => rows.map(([k, v]) => `${k}: ${v}`).join("\n");
  if ("ticket" in b) {
    const k = b.ticket;
    return `${k.label}\n${lines([[t.reference, k.reference], [t.session, `${k.date}, ${k.time}`], [t.room, k.room], k.left, ...(k.right ? [k.right] : [])])}`;
  }
  if ("title" in b) return b.title;
  if ("text" in b) return b.text;
  if ("card" in b) return lines(b.card);
  if ("sessions" in b) return b.sessions.map((r) =>
    [r.time, r.room, r.guest, ...(r.phone ? [r.phone] : []), ...(r.pending ? [b.pendingLabel] : [])].join(" · ")).join("\n");
  if ("code" in b) return b.code;
  return `${b.button}: ${b.url}`;
}

/** The designed and the plain-text version come from the same blocks, so they can't disagree. */
function compose(
  o: { subject: string; from: Sender; sender: string; preview: string; blocks: Block[]; footer: string[] }, locale: Locale,
): RenderedEmail {
  return {
    subject: o.subject,
    html: page({ locale, from: o.from, preview: o.preview, blocks: o.blocks.map(blockHtml), footer: o.footer }),
    text: [o.sender, ...o.blocks.map((b) => blockText(b, locale)), o.footer.join("\n")].join("\n\n"),
  };
}

function asStudio(d: StudioIdentity, locale: Locale) {
  return {
    from: { name: d.studioName, logoUrl: d.logoUrl }, sender: d.studioName,
    footer: [[d.studioName, d.address].filter(isText).join(" · "), d.canReply && getDictionary(locale).email.replyToStudio].filter(isText),
  };
}

/** `studioName`: which studio it is about, for people who run several. */
function asPlatform(studioName?: string) {
  const name = getDictionary("fr").app.name;
  return { from: "platform" as const, sender: name, footer: [studioName, `${name} · ${new URL(appUrl()).host}`].filter(isText) };
}

/** Pure: subject, HTML and plain text for one booking email, in the studio's language. */
export function renderEmail(kind: EmailKind, data: BookingEmailData, locale: Locale): RenderedEmail {
  const dict = getDictionary(locale);
  const t = dict.email;
  const money = (m: number) => formatMoney(m, data.currency, locale);
  const refund = data.refundMinor ?? 0;
  const f = (s: string) => fill(s, {
    studio: data.studioName, reference: data.reference, deadline: data.deadlineLabel ?? "", guest: data.guestName, refund: money(refund), deposit: money(data.depositMinor),
  });

  const deposit = data.depositMinor;
  const balance = data.totalMinor - deposit;
  const total: Row = [t.total, money(data.totalMinor)];
  // What the guest has paid, and what is left for the day itself.
  const paid: [Row, Row | null] = deposit > 0 && balance <= 0
    ? [[t.allPaid, money(data.totalMinor)], null]
    : [deposit > 0 ? [t.depositPaid, money(deposit)] : total, balance > 0 ? [t.toPayAtStudio, money(balance)] : null];
  const back: [Row, Row | null] = [
    deposit > 0 ? [t.deposit, money(deposit)] : total,
    refund > 0 ? [data.paidByCard ? t.refunded : t.toRefund, money(refund)] : deposit > 0 ? total : null,
  ];
  const balanceLine = deposit > 0 && balance > 0 && t.balance;
  // Part of the deposit only: say how much of it, never that the deposit was that much.
  const part = refund < deposit;
  const refundLine = refund > 0 && f(data.paidByCard ? (part ? t.refundPartLineCard : t.refundLineCard) : part ? t.refundPartLine : t.refundLine);
  const reasonLine = data.reason && fill(t.reasonLine, { reason: data.reason });
  const address: Row[] = data.address ? [[t.address, data.address]] : [];
  const phone: Row[] = data.guestPhone ? [[t.phone, data.guestPhone]] : [];
  const mine = data.bookingUrl ? { label: t.guestCta, url: data.bookingUrl } : null;
  const staff = (label: string) => (data.dashboardUrl ? { label, url: data.dashboardUrl } : null);

  type Entry = {
    subject: string; label: string; amounts: [Row, Row | null]; title: string; body: (string | false | undefined)[];
    card?: Row[]; mono?: boolean; after?: string; cta?: { label: string; url: string } | null; void?: boolean; staff?: boolean;
  };
  const entries: Record<EmailKind, () => Entry> = {
    deposit_instructions: () => ({
      subject: t.instructionsSubject, label: t.instructionsLabel, title: t.instructionsTitle, body: [t.instructionsIntro], after: t.instructionsOutro,
      amounts: [[t.depositToSend, money(deposit)], [t.before, data.deadlineLabel ?? ""]],
      card: (data.instructions ?? []).map((m) => [dict.booking.methods[m.method] + (m.holder ? ` · ${m.holder}` : ""), m.number]),
    }),
    booking_confirmed: () => ({
      subject: t.confirmedSubject, label: t.confirmedLabel, title: t.confirmedTitle, amounts: paid, cta: mine,
      body: [[deposit > 0 && t.depositReceived, balanceLine].filter(isText).join(" ")],
    }),
    request_received: () => ({
      subject: t.requestSubject, label: t.requestLabel, title: t.requestTitle, amounts: paid, cta: mine, body: [t.requestIntro, balanceLine],
    }),
    booking_reminder: () => ({
      subject: t.reminderSubject, label: t.reminderLabel, title: t.reminderTitle, amounts: paid, cta: mine, body: [balanceLine], card: address, mono: false,
    }),
    booking_reminder_2h: () => ({
      subject: t.reminder2hSubject, label: t.reminder2hLabel, title: t.reminder2hSubject, amounts: paid, cta: mine, body: [balanceLine], card: address, mono: false,
    }),
    request_declined: () => ({
      subject: t.declinedSubject, label: t.declinedLabel, title: t.declinedTitle, amounts: back, body: [reasonLine, refundLine], void: true,
    }),
    booking_cancelled: () => ({
      subject: t.cancelledSubject, label: t.cancelledLabel, title: t.cancelledTitle, amounts: back, body: [reasonLine, refundLine], void: true,
    }),
    request_expired: () => ({
      subject: t.expiredSubject, label: t.expiredLabel, title: t.expiredTitle, amounts: back, body: [t.expiredIntro, refundLine], void: true,
    }),
    client_cancel_confirmed: () => ({
      subject: t.clientCancelSubject, label: t.cancelledLabel, title: t.clientCancelTitle, amounts: back, body: [refundLine || (deposit > 0 && t.depositKept)], void: true,
    }),
    late_payment: () => ({
      subject: t.latePaymentSubject, label: t.lateLabel, title: t.lateTitle, amounts: back, void: true,
      body: [t.latePaymentIntro, refund > 0 && t.refundLineCard],
    }),
    deposit_pending: () => ({
      subject: t.pendingSubject, label: t.pendingLabel, title: t.pendingTitle, body: [t.pendingIntro], card: phone, cta: staff(t.pendingCta), staff: true,
      amounts: [[t.depositToReceive, money(deposit)], [t.before, data.deadlineLabel ?? ""]],
    }),
    booking_paid: () => ({
      subject: t.bookingPaidSubject, label: t.confirmedLabel, title: t.bookingPaidTitle, body: [t.bookingPaidIntro], card: phone,
      amounts: [[t.depositPaid, money(deposit)], total], cta: staff(t.bookingCta), staff: true,
    }),
    request_paid: () => ({
      subject: t.requestPaidSubject, label: t.digestPending, title: t.requestPaidTitle, body: [t.requestPaidIntro], card: phone,
      amounts: [[t.depositPaid, money(deposit)], total], cta: staff(t.requestCta), staff: true,
    }),
    client_cancelled: () => ({
      subject: t.clientCancelledSubject, label: t.cancelledLabel, title: t.clientCancelledTitle, card: phone, amounts: back, void: true, staff: true,
      body: [t.clientCancelledIntro, refund > 0 ? (data.paidByCard ? t.refundDueCard : t.refundDue) : deposit > 0 && t.depositKeptStudio],
      cta: data.paidByCard ? null : staff(t.refundsCta),
    }),
  };
  const e = entries[kind]();

  const date = capital(data.dateLabel);
  return compose({
    ...(e.staff ? asPlatform(data.studioName) : asStudio(data, locale)),
    subject: f(e.subject), preview: `${date}, ${data.timeLabel} · ${data.room}`,
    blocks: [
      { ticket: { label: e.label, reference: data.reference, date, time: data.timeLabel, room: data.room, left: e.amounts[0], right: e.amounts[1], void: e.void } },
      { title: f(e.title) },
      // Lines already filled (a typed reason, say) must not be filled again.
      ...e.body.filter(isText).map((s) => ({ text: s === reasonLine ? s : f(s) })),
      ...(e.card?.length ? [{ card: e.card, mono: e.mono }] : []),
      ...(e.after ? [{ text: f(e.after) }] : []),
      ...(e.cta ? [{ button: e.cta.label, url: e.cta.url }] : []),
    ],
  }, locale);
}

/** Pure: the 6-digit code a guest asked for on /mes-reservations. */
export function renderLookupCodeEmail(data: StudioIdentity & { code: string }, locale: Locale): RenderedEmail {
  const t = getDictionary(locale).email;
  return compose({
    ...asStudio(data, locale), subject: fill(t.codeSubject, { studio: data.studioName, code: data.code }), preview: t.codeIntro,
    blocks: [{ title: t.codeTitle }, { code: data.code }, { text: t.codeIntro }, { text: t.codeOutro }],
  }, locale);
}

/** Pure: the studio's evening email listing tomorrow's sessions. */
export function renderStudioDigestEmail(
  d: { studioName: string; dayLabel: string; rows: DigestRow[]; dashboardUrl: string }, locale: Locale,
): RenderedEmail {
  const t = getDictionary(locale).email;
  const one = d.rows.length === 1;
  const vars = { studio: d.studioName, n: String(d.rows.length) };
  const day = `${capital(d.dayLabel)}, ${d.studioName}`;
  return compose({
    ...asPlatform(), subject: fill(one ? t.digestSubjectOne : t.digestSubjectMany, vars), preview: day,
    blocks: [
      { title: fill(one ? t.digestTitleOne : t.digestTitleMany, vars) }, { text: day },
      { sessions: d.rows, pendingLabel: t.digestPending }, { button: t.digestCta, url: d.dashboardUrl },
    ],
  }, locale);
}

export type RefundAlertRow = { reference: string; amount: string; guest: string | null };

/** Pure: refunds a studio still has to make, for the studio (48 h) or the platform (7 days). */
export function renderRefundAlertEmail(
  d: { audience: "studio" | "admin"; studioName: string; rows: RefundAlertRow[]; dashboardUrl: string }, locale: Locale,
): RenderedEmail {
  const t = getDictionary(locale).email;
  const studio = d.audience === "studio";
  const one = d.rows.length === 1;
  const f = (s: string) => fill(s, { studio: d.studioName, n: String(d.rows.length) });
  const intro = f(studio ? t.refundAlertIntro : t.refundAlertAdminIntro);
  return compose({
    ...asPlatform(d.studioName), preview: intro,
    subject: f(studio ? (one ? t.refundAlertSubjectOne : t.refundAlertSubjectMany) : t.refundAlertAdminSubject),
    blocks: [
      { title: f(studio ? (one ? t.refundAlertTitleOne : t.refundAlertTitleMany) : t.refundAlertAdminTitle) }, { text: intro },
      { card: d.rows.map((r) => [[r.reference, r.guest].filter(isText).join(" · "), r.amount]) },
      // The platform admin can't open a studio's dashboard, so only the studio gets the button.
      ...(studio ? [{ button: t.refundsCta, url: d.dashboardUrl }] : []),
    ],
  }, locale);
}

/** Pure: a request from the landing page's contact form, for the platform. */
export function renderContactEmail(d: { studio: string; city: string; email: string; phone: string; message: string }): RenderedEmail {
  const t = getDictionary("fr").landing.contact.mail;
  const heading = fill(t.title, { studio: d.studio });
  return compose({
    ...asPlatform(), subject: fill(t.subject, { studio: d.studio }), preview: [d.city, d.message].filter(isText).join(" · "),
    blocks: [
      { title: heading }, ...(d.message ? [{ text: d.message }] : []),
      { card: [[t.studio, d.studio], [t.city, d.city], [t.email, d.email], ...(d.phone ? [[t.phone, d.phone] as Row] : [])], mono: false },
      { text: t.reply },
    ],
  }, "fr");
}

/** Pure: a short email around one link (sign-up, staff invitation, setup reminder). */
export function renderLinkEmail(
  d: { heading: string; subject: string; intro: string; cta: string; url: string; outro: string },
): RenderedEmail {
  return compose({
    ...asPlatform(), subject: d.subject, preview: d.intro,
    blocks: [{ title: d.heading }, { text: d.intro }, { button: d.cta, url: d.url }, { text: d.outro }],
  }, "fr");
}
