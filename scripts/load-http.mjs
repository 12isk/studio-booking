// Guests browsing one studio, in steps of more and more guests at once. Refuses anything but this computer.
// Usage: node scripts/load-http.mjs [port] [seconds per step] [guests, e.g. 10,50,200]
// The app must run as a production build against scripts/load-stub.mjs or a throwaway database (see supabase/load/README.md).
import http from "node:http";
const [port = "3100", seconds = "4", steps = "10,50,200"] = process.argv.slice(2);
const HOST = "127.0.0.1"; // never a parameter: this must not be pointed at the live site
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const date = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
const slots = `offering=${id(21)}&room=${id(11)}&minutes=120&date=${date}`;
// share of the traffic, name, path
const mix = [
  [30, "studio page", "/"],
  [20, "/reserver", "/reserver"],
  [20, "/reserver + times", `/reserver?${slots}`],
  [30, "availability", `/api/availability?${slots}`],
];
const agent = new http.Agent({ keepAlive: true, maxSockets: 1000 });
const get = (path) => new Promise((resolve) => {
  const t = performance.now();
  const req = http.get({ host: HOST, port, path, agent, headers: { Host: "load-1.localhost" } }, (res) => {
    res.resume();
    res.on("end", () => resolve({ ms: performance.now() - t, ok: res.statusCode === 200 }));
  });
  req.setTimeout(15_000, () => req.destroy(new Error("timeout")));
  req.on("error", () => resolve({ ms: performance.now() - t, ok: false }));
});
const pick = () => { let n = Math.random() * 100; return mix.find(([share]) => (n -= share) < 0) ?? mix[0]; };
const pct = (list, p) => list[Math.min(list.length - 1, Math.floor(list.length * p))]?.toFixed(0) ?? "-";

for (const [, , path] of mix) await get(path); // warm up
let failed = 0;
for (const guests of steps.split(",").map(Number)) {
  const seen = new Map(mix.map(([, name]) => [name, []]));
  let bad = 0;
  const end = performance.now() + Number(seconds) * 1000;
  await Promise.all(Array.from({ length: guests }, async () => {
    while (performance.now() < end) {
      const [, name, path] = pick();
      const r = await get(path);
      if (r.ok) seen.get(name).push(r.ms); else bad++;
    }
  }));
  const total = [...seen.values()].reduce((n, l) => n + l.length, 0);
  console.log(`\n${guests} guests: ${(total / seconds).toFixed(0)} requests/s, ${bad} failed`);
  for (const [name, list] of seen) {
    list.sort((a, b) => a - b);
    console.log(`  ${name.padEnd(18)} p50 ${pct(list, 0.5).padStart(5)} ms   p95 ${pct(list, 0.95).padStart(5)} ms   p99 ${pct(list, 0.99).padStart(5)} ms`);
  }
  failed += bad;
}
agent.destroy();
process.exitCode = failed ? 1 : 0;
