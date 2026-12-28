// Stand-in for Supabase in app load tests: one fake studio, fixed answers, a set delay per request.
// Usage: node scripts/load-stub.mjs [port] [delay ms]   GET /_stats returns and resets the request counts.
import { createServer } from "node:http";
const [port = 55480, delay = 5] = process.argv.slice(2).map(Number);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const answers = {
  studios: [{
    id: id(1), slug: "load-1", name: "Load 1", status: "live", country: "CI", currency: "XOF", timezone: "Africa/Abidjan", locale: "fr",
    logo_path: null, primary_color: "#111111", brand_color_2: null, brand_angle: 135, contact_email: null, contact_phone: null, address: "Abidjan",
    booking_mode: "instant", deposit_percent: 30, refund_rule: { tiers: [{ hours_before: 24, percent: 100 }] }, slot_step_minutes: 30,
    lead_time_minutes: 120, horizon_days: 60, buffer_minutes: 30, hold_minutes: 10, cover_path: null, tagline: null, gallery_paths: [],
  }],
  rooms: [1, 2].map((r) => ({ id: id(10 + r), name: `Room ${r}`, description: null, photo_path: null })),
  offerings: [{ id: id(21), name: "Session", kind: "hourly", price_minor: 10000, duration_minutes: null, min_minutes: 60, max_minutes: 240, room_id: null, description: null }],
  addons: [],
  opening_hours: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ weekday: d, start_minute: 480, end_minute: 1380, room_id: null })),
  payment_accounts: [],
  "rpc/busy_ranges": [],
};
let counts = {};
createServer((req, res) => {
  const name = req.url.split("?")[0].replace("/rest/v1/", "");
  res.setHeader("Content-Type", "application/json");
  if (name === "/_stats") { res.end(JSON.stringify(counts)); counts = {}; return; }
  counts[name] = (counts[name] ?? 0) + 1;
  req.resume();
  setTimeout(() => {
    if (!(name in answers)) { console.error("not in the stub:", req.method, req.url); res.statusCode = 404; }
    res.end(JSON.stringify(answers[name] ?? { message: "not in the stub" }));
  }, delay);
}).listen(port, "127.0.0.1", () => console.log(`stub on ${port}, ${delay} ms per request`));
