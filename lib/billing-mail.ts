import { closesFrom, type Stage } from "@/lib/billing-rules";
import { renderLinkEmail, type RenderedEmail } from "@/lib/email/templates";
import { dateLabel } from "@/lib/format";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { formatMoney, type Currency } from "@/lib/money";

const t = fr.billing.mail;

/** Pure: what the owners read at each stage of an unpaid subscription. */
export function billingMail(stage: Exclude<Stage, 0>, d: {
  studio: { name: string; slug: string; currency: string; timezone: string };
  priceMinor: number; due: Date; card: boolean; canReply: boolean; appUrl: string;
}, now: Date): RenderedEmail {
  const copy = stage === 1 ? t.soon : stage === 2 ? (d.card ? t.card : t.due) : stage === 3 ? t.warning : t.closed;
  const values = {
    studio: d.studio.name, amount: formatMoney(d.priceMinor, d.studio.currency as Currency), date: dateLabel(d.due, d.studio.timezone),
    closes: dateLabel(closesFrom(d.due, now, 7), d.studio.timezone),
  };
  const subject = fill(copy.subject, values);
  return renderLinkEmail({
    heading: subject, subject, intro: fill(copy.text, values), cta: t.cta, url: `${d.appUrl}/d/${d.studio.slug}/abonnement`,
    outro: d.canReply ? t.outroReply : t.outro,
  });
}
