// Change ?v= on an image when its file changes: Gmail caches images by address.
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

// Gmail's dark mode darkens colours but keeps their tint (the warm stone turned olive) and leaves background images
// alone. So the page is white underneath, which Gmail turns into its own neutral dark, and a see-through warm layer
// makes it stone again everywhere else: white under rgba(45,45,15,.1) is exactly #eaeae7. Cards get a faint white
// layer: no change on white, a little lighter than the page in the dark.
const PAGE = "background-color:#ffffff;background-image:linear-gradient(rgba(45,45,15,.1),rgba(45,45,15,.1));";
const CARD = "background-color:#ffffff;background-image:linear-gradient(rgba(255,255,255,.06),rgba(255,255,255,.06));";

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
  return `<!doctype html><html lang="${o.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><style>:root{color-scheme:light}${MOTION}</style></head>
<body style="margin:0;padding:0;${PAGE}"><div style="display:none;max-height:0;overflow:hidden">${esc(o.preview)}</div>
<table ${TABLE} bgcolor="${STONE}" style="${PAGE}"><tr><td align="center" style="padding:28px 20px 32px"><table ${TABLE} align="center" style="max-width:520px;margin:0 auto;text-align:left">
${[header(o.from), ...o.blocks, foot].join("\n")}
</table></td></tr></table></body></html>`;
}

export type Ticket = {
  label: string; reference: string; date: string; time: string; room: string;
  left: [label: string, value: string]; right?: [label: string, value: string] | null;
  /** The session doesn't stand: paper, time struck out, no movement. */
  void?: boolean;
};

// Light at the top left, shade at the bottom right. See-through only: Gmail's dark mode keeps background images
// but changes the colour under them, so the black ticket turns light and keeps its shape (an opaque gradient kept it
// black under dark text).
const SHEEN = "linear-gradient(160deg,rgba(255,255,255,.06) 0%,rgba(255,255,255,0) 45%,rgba(0,0,0,.18) 100%)";

/** The session, like the ticket on the booking page. Gmail's dark mode turns the black ticket light with dark text,
 *  and the see-through grey wave shows on both. */
export function ticket(t: Ticket): string {
  const c = t.void
    ? { bg: "#f7f7f5", ink: "#63635f", soft: "#63635f", extra: `border:1px solid ${LINE};` }
    : { bg: "#141414", ink: "#ededed", soft: "#a1a1a6", extra: "" };
  const notch = (side: "left" | "right") => {
    const line = t.void ? `border:1px solid ${LINE};border-${side}:0;margin-${side}:-1px;box-sizing:border-box;` : "";
    return `<td width="11" style="padding:0;width:11px"><div style="width:11px;height:22px;${PAGE}border-radius:${side === "left" ? "0 11px 11px 0" : "11px 0 0 11px"};${line}"></div></td>`;
  };
  const middle = t.void
    ? '<td style="padding:0 8px"><div style="border-top:1px dashed #c9c9c3;height:0"></div></td>'
    : `<td style="padding:0 9px"><img src="${esc(appUrl())}/email/onde.gif?v=2" alt="" width="100%" height="36" style="display:block;width:100%;height:36px"></td>`;
  const amount = ([label, value]: [string, string], align: "left" | "right") =>
    `<td align="${align}" valign="top" style="${align === "right" ? "padding-left:16px;" : ""}${SANS}font-size:13px;color:${c.soft}">${esc(label)}<div style="${MONO}font-size:19px;line-height:24px;letter-spacing:-1.2px;word-spacing:-3px;color:${c.ink};margin-top:4px">${esc(value)}</div></td>`;
  const time = t.void ? `<span style="text-decoration:line-through">${esc(t.time)}</span>` : esc(t.time);
  const radius = t.void ? 19 : 20; // inside the 1px border
  return `<tr><td><table class="tk" ${TABLE} bgcolor="${c.bg}" style="background-color:${c.bg};${c.extra}border-radius:20px;border-collapse:separate;color:${c.ink}"><tr><td style="padding:0">
<div style="background-image:${SHEEN};border-radius:${radius}px"><table ${TABLE} style="color:${c.ink}">
<tr><td colspan="3" style="padding:20px 20px 16px"><table ${TABLE}><tr><td style="${SANS}font-size:13px;color:${c.soft}">${esc(t.label)}</td><td align="right" style="${MONO}font-size:13px;color:${c.soft}">${esc(t.reference)}</td></tr></table>
<div style="${SANS}font-size:19px;line-height:24px;letter-spacing:-.3px;margin-top:16px;color:${c.ink}">${esc(t.date)}</div><div style="${MONO}font-size:39px;line-height:42px;letter-spacing:-3px;white-space:nowrap;margin-top:4px;color:${c.ink}">${time}</div><div style="${SANS}${WRAP}font-size:15px;line-height:21px;color:${c.soft};margin-top:4px">${esc(t.room)}</div></td></tr>
<tr>${notch("left")}${middle}${notch("right")}</tr>
<tr><td colspan="3" style="padding:12px 20px 20px"><table ${TABLE}><tr>${amount(t.left, "left")}${t.right ? amount(t.right, "right") : ""}</tr></table></td></tr></table></div></td></tr></table></td></tr>`;
}

export const title = (s: string) =>
  `<tr><td class="up" style="padding:24px 4px 0"><h1 style="margin:0;${SANS}${WRAP}font-size:24px;line-height:28px;letter-spacing:-.6px;font-weight:400;color:${INK}">${esc(s)}</h1></td></tr>`;

/** `gap`: more room above, under a card or a button. */
export const text = (s: string, gap = false) =>
  `<tr><td class="up" style="padding:${gap ? 16 : 8}px 4px 0;${SANS}${WRAP}font-size:15px;line-height:21px;color:${INK_2}">${esc(s)}</td></tr>`;

const box = (rows: string) =>
  `<tr><td style="padding-top:16px"><table ${TABLE} bgcolor="#ffffff" style="${CARD}border-radius:16px;border-collapse:separate;padding:4px 20px">${rows}</table></td></tr>`;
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
