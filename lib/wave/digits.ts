// "404" in an extra heavy grotesque, for the 404 page's wave. Drawn with arithmetic, so there is no font to load:
// each grain only needs a point inside the digits.

/** Width / height of the whole number. */
export const DIGITS_ASPECT = 2.45;
const FOUR = 0.338;
const ZERO = 0.31;

/** x and y from 0 to 1 inside one 4, y downwards. */
function inFour(x: number, y: number): boolean {
  if (x >= 0.5 && x <= 0.83) return true; // stem
  if (y >= 0.6 && y <= 0.8) return true; // bar
  if (x > 0.5 || y > 0.8) return false;
  const outside = y < 0.6 * (1 - x / 0.46);
  const counter = x > 0.24 && y > 0.6 - (0.35 * (x - 0.24)) / 0.26;
  return !outside && !counter;
}

function inZero(x: number, y: number): boolean {
  const u = Math.abs(x - 0.5), v = Math.abs(y - 0.5);
  const oval = (w: number, h: number, p: number) => (u / w) ** p + (v / h) ** p <= 1;
  return oval(0.5, 0.5, 2.35) && !oval(0.165, 0.32, 2.2);
}

/** Is this point (0 to 1 across the whole number, y downwards) inside a digit? */
export function inDigits(x: number, y: number): boolean {
  if (x < 0 || x > 1 || y < 0 || y > 1) return false;
  if (x <= FOUR) return inFour(x / FOUR, y);
  if (x >= 1 - FOUR) return inFour((x - 1 + FOUR) / FOUR, y);
  return inZero((x - (1 - ZERO) / 2) / ZERO, y);
}

/**
 * A point inside the digits for each grain. Grains keep their left-to-right order, so the wave swells into the
 * number instead of flying apart.
 * @param places each grain's place in the wave (x, y pairs), x from 0 to 1
 * @returns x, y pairs
 */
export function digitPoints(places: Float32Array): Float32Array {
  const count = places.length / 2;
  const points: [number, number][] = [];
  while (points.length < count) {
    const x = Math.random(), y = Math.random();
    if (inDigits(x, y)) points.push([x, y]);
  }
  points.sort((p, q) => p[0] - q[0]);
  const order = Array.from({ length: count }, (_, i) => i).sort((i, j) => places[i * 2] - places[j * 2]);
  const out = new Float32Array(count * 2);
  order.forEach((grain, i) => out.set(points[i], grain * 2));
  return out;
}
