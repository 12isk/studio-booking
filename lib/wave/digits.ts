// "404" in a bold grotesque, for the 404 page's wave. Drawn with arithmetic, so there is no font to load:
// each grain only needs a point inside the digits.

const FOUR = 0.8, ZERO = 0.76, GAP = 0.102; // widths, for digits 1 high
/** Strokes about 15 % thinner on phones: small digits fill up sooner. */
export const PHONE_WEIGHT = 0.855;
/** Width / height of the whole number. */
export const DIGITS_ASPECT = FOUR * 2 + ZERO + GAP * 2;

/** x and y from 0 to 1 inside one 4, y downwards. */
function inFour(x: number, y: number, weight: number): boolean {
  if (x < 0 || x > 1) return false;
  const stem = 0.8075 - 0.3025 * weight, top = 0.6975 - 0.0905 * weight, bottom = 0.6975 + 0.0905 * weight;
  if (x >= stem && x <= 0.8075) return true; // stem
  if (y >= top && y <= bottom) return true; // bar
  if (x > stem || y > bottom) return false;
  const slope = top / (stem - 0.025);
  return y >= top - slope * x && y <= top - slope * (x - 0.2365 * weight); // the diagonal, between two parallel lines
}

function inZero(x: number, y: number, weight: number): boolean {
  const u = Math.abs(x - 0.5), v = Math.abs(y - 0.5);
  const oval = (w: number, h: number, p: number) => (u / w) ** p + (v / h) ** p <= 1;
  return oval(0.5, 0.5, 2.35) && !oval(0.5 - 0.2915 * weight, 0.5 - 0.1595 * weight, 2.25);
}

/** Is this point (0 to 1 across the whole number, y downwards) inside a digit? Weight 1 is bold; less is thinner. */
export function inDigits(x: number, y: number, weight = 1): boolean {
  if (y < 0 || y > 1) return false;
  const at = x * DIGITS_ASPECT;
  return inFour(at / FOUR, y, weight) || inZero((at - FOUR - GAP) / ZERO, y, weight)
    || inFour((at - DIGITS_ASPECT + FOUR) / FOUR, y, weight);
}

/**
 * A point inside the digits for each grain. Grains keep their left-to-right order, so a grain near the
 * left edge of the screen lands in the first digit.
 * @param places each grain's place in the wave (x, y pairs), x from 0 to 1
 * @returns x, y pairs
 */
export function digitPoints(places: Float32Array, weight = 1): Float32Array {
  const count = places.length / 2;
  const points: [number, number][] = [];
  while (points.length < count) {
    const x = Math.random(), y = Math.random();
    if (inDigits(x, y, weight)) points.push([x, y]);
  }
  points.sort((p, q) => p[0] - q[0]);
  const order = Array.from({ length: count }, (_, i) => i).sort((i, j) => places[i * 2] - places[j * 2]);
  const out = new Float32Array(count * 2);
  order.forEach((grain, i) => out.set(points[i], grain * 2));
  return out;
}
