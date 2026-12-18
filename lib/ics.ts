// iCalendar (RFC 5545) text for the staff calendar feed. Pure; times are written in UTC.

export type IcsEvent = {
  uid: string; start: Date; end: Date; summary: string; description: string; url?: string;
  status: "CONFIRMED" | "TENTATIVE";
};

/** Escapes a TEXT value: backslash, semicolon, comma, any line break (CRLF, CR, LF). Control characters other
 *  than tab are dropped: a bare one breaks the content line in strict parsers. */
export function icsEscape(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

/** Folds a content line at 75 octets (continuations start with one space), never inside a UTF-8 character. */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch, "utf8");
    const limit = parts.length === 0 ? 75 : 74; // continuation lines carry the leading space
    if (size + n > limit) { parts.push(cur); cur = ""; size = 0; }
    cur += ch;
    size += n;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function renderIcs(cal: { name: string; timeZone: string; events: IcsEvent[]; now: Date }): string {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//studio-booking//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsEscape(cal.name)}`, `X-WR-TIMEZONE:${cal.timeZone}`,
  ];
  for (const e of cal.events) {
    lines.push(
      "BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${stamp(cal.now)}`, `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`,
      `SUMMARY:${icsEscape(e.summary)}`, `DESCRIPTION:${icsEscape(e.description)}`,
      ...(e.url ? [`URL:${e.url}`] : []), `STATUS:${e.status}`, "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
