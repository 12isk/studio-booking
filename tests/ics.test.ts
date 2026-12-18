import { describe, expect, it } from "vitest";
import { foldLine, icsEscape, renderIcs } from "@/lib/ics";

const now = new Date("2027-01-10T12:00:00Z");
const ev = {
  uid: "b1@studio-booking", start: new Date("2027-01-10T14:00:00Z"), end: new Date("2027-01-10T17:00:00Z"),
  summary: "À valider · Studio A · Awa", description: "Awa\n+225 07 00 00 00 00", url: "http://localhost:3000/d/x/r/AB12",
  status: "TENTATIVE" as const,
};

describe("renderIcs", () => {
  const out = renderIcs({ name: "Demo, Abidjan", timeZone: "Africa/Abidjan", events: [ev], now });

  it("is a calendar with CRLF line ends only", () => {
    expect(out.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//studio-booking//FR\r\nCALSCALE:GREGORIAN\r\nMETHOD:PUBLISH\r\n")).toBe(true);
    expect(out).toContain("X-WR-CALNAME:Demo\\, Abidjan\r\n");
    expect(out).toContain("X-WR-TIMEZONE:Africa/Abidjan\r\n");
    expect(out.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(out.replace(/\r\n/g, "")).not.toContain("\n");
  });
  it("writes the event in UTC", () => {
    for (const line of ["BEGIN:VEVENT", "UID:b1@studio-booking", "DTSTAMP:20270110T120000Z", "DTSTART:20270110T140000Z",
      "DTEND:20270110T170000Z", "STATUS:TENTATIVE", "END:VEVENT"]) expect(out).toContain(`${line}\r\n`);
    expect(out).toContain("DESCRIPTION:Awa\\n+225 07 00 00 00 00\r\n");
  });
  it("has no event when there are none", () => {
    const empty = renderIcs({ name: "D", timeZone: "Europe/Paris", events: [], now });
    expect(empty).not.toContain("VEVENT");
    expect(empty.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});

describe("icsEscape", () => {
  it("escapes backslash, semicolon, comma and newline", () => {
    expect(icsEscape("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });
  it("turns a lone carriage return into a newline and drops control characters", () => {
    expect(icsEscape("a\rb\r\nc")).toBe("a\\nb\\nc");
    expect(icsEscape("x\u0000y\u0007z\u007f\tw")).toBe("xyz\tw");
  });
});

describe("foldLine", () => {
  const octets = (s: string) => Buffer.byteLength(s, "utf8");
  it("folds long ASCII lines at 75 octets", () => {
    const line = "DESCRIPTION:" + "x".repeat(200);
    const parts = foldLine(line).split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(octets(p)).toBeLessThanOrEqual(75);
    for (const p of parts.slice(1)) expect(p.startsWith(" ")).toBe(true);
    expect(foldLine(line).replace(/\r\n /g, "")).toBe(line);
  });
  it("never splits a UTF-8 character", () => {
    const line = "SUMMARY:" + "é".repeat(100);
    const folded = foldLine(line);
    for (const p of folded.split("\r\n")) {
      expect(octets(p)).toBeLessThanOrEqual(75);
      expect(Buffer.from(p, "utf8").toString("utf8")).toBe(p);
      expect(p).not.toContain("�");
    }
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
  it("leaves short lines alone", () => {
    expect(foldLine("UID:x")).toBe("UID:x");
  });
});
