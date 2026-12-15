import { isoWeekday, localToUtc } from "@/lib/time";

export type OpeningWindow = {
  weekday: number;        // ISO 1-7, local
  startMinute: number;    // local minutes from midnight
  endMinute: number;      // may exceed 1440 (past midnight)
  roomId: string | null;  // null = every room
};

export type Busy = { start: Date; end: Date }; // already includes the other booking's buffer

export type SlotRequest = {
  date: string;              // local business day "YYYY-MM-DD"
  timeZone: string;
  roomId: string;
  hours: OpeningWindow[];
  busy: Busy[];              // bookings (occupied) + blocked slots for this room
  durationMinutes: number;   // real minutes of the session
  stepMinutes: number;       // grid of start times, in local wall-clock minutes
  bufferMinutes: number;     // this studio's buffer, added after the new session
  leadTimeMinutes: number;
  horizonDays: number;
  now: Date;
};

export type Slot = { start: Date; end: Date };

const overlaps = (a: Busy, b: Busy) => a.start < b.end && b.start < a.end;

/** Bookable start times for one room on one local business day.
 *  Mirrors the database rule: the new booking occupies [start, end + buffer) and must not overlap any busy range. */
export function generateSlots(req: SlotRequest): Slot[] {
  const weekday = isoWeekday(req.date);
  const windows = req.hours.filter(
    (w) => w.weekday === weekday && (w.roomId === null || w.roomId === req.roomId),
  );
  const earliest = req.now.getTime() + req.leadTimeMinutes * 60_000;
  const latest = req.now.getTime() + req.horizonDays * 86_400_000;
  const durationMs = req.durationMinutes * 60_000;
  const bufferMs = req.bufferMinutes * 60_000;

  const seen = new Set<number>();
  const slots: Slot[] = [];
  for (const w of windows) {
    const windowEnd = localToUtc(req.date, w.endMinute, req.timeZone) ??
      localToUtc(req.date, w.endMinute + 60, req.timeZone); // window ends inside a DST gap
    if (!windowEnd) continue;
    for (let m = w.startMinute; m < w.endMinute; m += req.stepMinutes) {
      const start = localToUtc(req.date, m, req.timeZone);
      if (!start) continue; // wall-clock time skipped by DST
      const end = new Date(start.getTime() + durationMs);
      if (end > windowEnd) break;
      if (start.getTime() < earliest || start.getTime() > latest) continue;
      if (seen.has(start.getTime())) continue;
      const occupied = { start, end: new Date(end.getTime() + bufferMs) };
      if (req.busy.some((b) => overlaps(occupied, b))) continue;
      seen.add(start.getTime());
      slots.push({ start, end });
    }
  }
  return slots.sort((a, b) => a.start.getTime() - b.start.getTime());
}
