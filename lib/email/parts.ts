// The pieces every email is built from (look: docs/superpowers/specs/2026-12-20-email-design.md).
// Inboxes remove SVG, data: images and masks, so images are files and shapes are plain boxes. Each piece escapes
// its own text: pass plain strings.
import { appUrl } from "@/lib/app-url";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const SANS = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;";
const MONO = "font-family:Menlo,Consolas,'Courier New',monospace;";
const STONE = "#eaeae7";
const INK = "#171717";
const INK_2 = "#525252";
const INK_3 = "#63635f";
const LINE = "#dcdcd7";
const WRAP = "word-break:break-word;overflow-wrap:anywhere;";
const TABLE = 'role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"';

// Gmail's dark mode (it ignores color-scheme) recolours inline colours but keeps background images, so the black
// ticket stays black while its light text turns dark. Two black layers blended with screen, then difference, give
// that text its own colour back, with or without dark mode. One pair per ticket section, every line a whole number
// of pixels: layer edges that fall between pixels show as hairlines. Only on dark backgrounds: on a light one they wash the
// text out, so light parts are left to Gmail, which turns them dark with light text. `u + .body` exists only in Gmail.
const keep = (html: string) => `<span class="gs" style="display:block"><span class="gd" style="display:block">${html}</span></span>`;
const GMAIL_DARK = "u + .body .gs{background:#000;mix-blend-mode:screen}u + .body .gd{background:#000;mix-blend-mode:difference}";

const MOTION = `@media (prefers-reduced-motion:no-preference){.tk{animation:tk .9s cubic-bezier(.16,1,.3,1) both}.up{animation:up .7s cubic-bezier(.16,1,.3,1) .25s both}}
@keyframes tk{from{opacity:0;transform:translateY(28px) rotate(-1.2deg)}}@keyframes up{from{opacity:0;transform:translateY(14px)}}`;

/** Guests see the studio; owners and staff see Studio Booking. */
export type Sender = { name: string; logoUrl?: string | null } | "platform";

const PLATFORM = "Studio Booking";

function header(from: Sender) {
  const name = from === "platform" ? PLATFORM : from.name;
  const src = from === "platform" ? `${appUrl()}/email/logo.png` : from.logoUrl;
  const size = from === "platform" ? 24 : 28;
  const logo = src
    ? `<td width="${size}" style="padding:0 10px 0 0;width:${size}px"><img src="${esc(src)}" alt="" width="${size}" height="${size}" style="display:block;width:${size}px;height:${size}px;object-fit:contain;border-radius:8px"></td>`
    : "";
  return `<tr><td style="padding:0 4px 20px"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>${logo}<td style="${SANS}${WRAP}font-size:19px;line-height:28px;letter-spacing:-.3px;font-weight:500;color:${INK}">${esc(name)}</td></tr></table></td></tr>`;
}

/** The whole email. `preview` is the line inboxes show after the subject. */
export function page(o: { locale: "fr" | "en"; from: Sender; preview: string; blocks: string[]; footer: string[] }): string {
  const foot = `<tr><td style="padding:28px 4px 0"><div style="border-top:1px solid ${LINE};padding-top:16px;${SANS}${WRAP}font-size:13px;line-height:20px;color:${INK_3}">${o.footer.map(esc).join("<br>")}</div></td></tr>`;
  return `<!doctype html><html lang="${o.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><style>:root{color-scheme:light}${GMAIL_DARK}${MOTION}</style></head>
<body class="body" style="margin:0;padding:0;background:${STONE}"><div style="display:none;max-height:0;overflow:hidden">${esc(o.preview)}</div>
<table ${TABLE} bgcolor="${STONE}" style="background:${STONE}"><tr><td align="center" style="padding:28px 20px 32px"><table ${TABLE} align="center" style="max-width:520px;margin:0 auto;text-align:left">
${[header(o.from), ...o.blocks, foot].join("\n")}
</table></td></tr></table></body></html>`;
}

export type Ticket = {
  label: string; reference: string; date: string; time: string; room: string;
  left: [label: string, value: string]; right?: [label: string, value: string] | null;
  /** The session doesn't stand: paper, time struck out, no movement. */
  void?: boolean;
};

/** The session, like the ticket on the booking page. */
export function ticket(t: Ticket): string {
  const c = t.void
    ? { bg: "#f7f7f5", ink: "#63635f", soft: "#63635f", extra: `border:1px solid ${LINE};` }
    : { bg: "#141414", ink: "#ededed", soft: "#a1a1a6", extra: "background-image:linear-gradient(160deg,#222222 0%,#141414 45%,#0d0d0d 100%);" };
  const notch = (side: "left" | "right") => {
    const line = t.void ? `border:1px solid ${LINE};border-${side}:0;margin-${side}:-1px;box-sizing:border-box;` : "";
    return `<td width="11" style="padding:0;width:11px"><div style="width:11px;height:22px;background:${STONE};border-radius:${side === "left" ? "0 11px 11px 0" : "11px 0 0 11px"};${line}"></div></td>`;
  };
  const middle = t.void
    ? '<td style="padding:0 8px"><div style="border-top:1px dashed #c9c9c3;height:0"></div></td>'
    : `<td style="padding:0 9px"><img src="${esc(appUrl())}/email/onde.gif" alt="" width="100%" height="36" style="display:block;width:100%;height:36px"></td>`;
  const ink = (html: string) => (t.void ? html : keep(html));
  const amount = ([label, value]: [string, string], align: "left" | "right") =>
    `<td align="${align}" valign="top" style="${align === "right" ? "padding-left:16px;" : ""}${SANS}font-size:13px;line-height:16px;color:${c.soft}">${esc(label)}<span style="display:block;${MONO}font-size:19px;line-height:24px;letter-spacing:-1.2px;word-spacing:-3px;color:${c.ink};margin-top:4px">${esc(value)}</span></td>`;
  const time = t.void ? `<span style="text-decoration:line-through">${esc(t.time)}</span>` : esc(t.time);
  return `<tr><td><table class="tk" ${TABLE} bgcolor="${c.bg}" style="background-color:${c.bg};${c.extra}border-radius:20px;border-collapse:separate;color:${c.ink}">
<tr><td colspan="3" style="padding:20px 20px 16px">${ink(`<table ${TABLE}><tr><td style="${SANS}font-size:13px;line-height:16px;color:${c.soft}">${esc(t.label)}</td><td align="right" style="${MONO}font-size:13px;line-height:16px;color:${c.soft}">${esc(t.reference)}</td></tr></table>
<span style="display:block;${SANS}font-size:19px;line-height:24px;letter-spacing:-.3px;margin-top:16px;color:${c.ink}">${esc(t.date)}</span><span style="display:block;${MONO}font-size:39px;line-height:42px;letter-spacing:-3px;white-space:nowrap;margin-top:4px;color:${c.ink}">${time}</span><span style="display:block;${SANS}${WRAP}font-size:15px;line-height:21px;color:${c.soft};margin-top:4px">${esc(t.room)}</span>`)}</td></tr>
<tr>${notch("left")}${middle}${notch("right")}</tr>
<tr><td colspan="3" style="padding:12px 20px 20px">${ink(`<table ${TABLE}><tr>${amount(t.left, "left")}${t.right ? amount(t.right, "right") : ""}</tr></table>`)}</td></tr></table></td></tr>`;
}

export const title = (s: string) =>
  `<tr><td class="up" style="padding:24px 4px 0"><h1 style="margin:0;${SANS}${WRAP}font-size:24px;line-height:28px;letter-spacing:-.6px;font-weight:400;color:${INK}">${esc(s)}</h1></td></tr>`;

/** `gap`: more room above, under a card or a button. */
export const text = (s: string, gap = false) =>
  `<tr><td class="up" style="padding:${gap ? 16 : 8}px 4px 0;${SANS}${WRAP}font-size:15px;line-height:21px;color:${INK_2}">${esc(s)}</td></tr>`;

const box = (rows: string) =>
  `<tr><td style="padding-top:16px"><table ${TABLE} bgcolor="#ffffff" style="background:#ffffff;border-radius:16px;border-collapse:separate;padding:4px 20px">${rows}</table></td></tr>`;
const rule = (i: number, all: unknown[]) => (i < all.length - 1 ? "border-bottom:1px solid #eeeeeb;" : "");

/** Label and value, one per line. `mono` for numbers people copy or compare. */
export function card(rows: [label: string, value: string][], mono = true): string {
  const value = mono ? `${MONO}font-size:19px;letter-spacing:-.8px;word-spacing:-1px;` : `${SANS}${WRAP}font-size:15px;line-height:21px;`;
  return box(rows.map(([k, v], i) =>
    `<tr><td style="${rule(i, rows)}padding:14px 12px 14px 0;${SANS}${WRAP}font-size:15px;line-height:21px;color:${INK_2}">${esc(k)}</td><td align="right" style="${rule(i, rows)}padding:14px 0;${value}color:${INK}">${esc(v)}</td></tr>`).join(""));
}

export type DigestRow = { time: string; room: string; guest: string; phone: string | null; pending: boolean };

export const sessions = (rows: DigestRow[], pendingLabel: string) => box(rows.map((r, i) =>
  `<tr><td valign="top" width="1" style="${rule(i, rows)}padding:14px 16px 14px 0;${MONO}font-size:19px;line-height:21px;letter-spacing:-1.4px;white-space:nowrap;color:${INK}">${esc(r.time)}</td><td style="${rule(i, rows)}${WRAP}padding:14px 0;${SANS}font-size:15px;line-height:21px;color:${INK}">${esc(r.guest)}<div style="font-size:13px;line-height:18px;color:${INK_3};margin-top:4px">${[r.room, ...(r.phone ? [r.phone] : [])].map(esc).join(" · ")}${r.pending ? `<span style="color:#b93d14"> · ${esc(pendingLabel)}</span>` : ""}</div></td></tr>`).join(""));

export const code = (s: string) =>
  box(`<tr><td align="center" style="padding:24px 0;${MONO}font-size:39px;line-height:42px;letter-spacing:2px;color:${INK}">${esc(s)}</td></tr>`);

export const button = (label: string, url: string) =>
  `<tr><td style="padding:20px 4px 0"><a href="${esc(url)}" style="display:block;text-align:center;text-decoration:none;padding:15px 20px;background:${INK};color:#ffffff;border-radius:999px;${SANS}font-size:15px;line-height:21px">${esc(label)}</a></td></tr>`;
