// Known-answer check for index.html: hexOffset (copied from its GLSL) must return the offset to the
// nearest point of a hexagonal grid with spacing s. Compared against brute force over the true lattice
// i*(s,0) + j*(s/2, s*sqrt(3)/2). Also: spikes stay flat below the critical field.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SQ3 = Math.sqrt(3);
const mod = (x, y) => x - y * Math.floor(x / y);   // GLSL mod, not JS %
const DROP_B = process.argv.includes('--control');  // control: use one rectangular grid only, must fail

// The JS below mirrors the page's GLSL; stop if the page no longer has that exact code.
const page = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../index.html', import.meta.url);
const src = readFileSync(page, 'utf8');
for (const line of ['vec2 r = vec2(1.0, 1.7320508) * s;', 'vec2 a = mod(p, r) - h;', 'vec2 b = mod(p - h, r) - h;',
  'return dot(a, a) < dot(b, b) ? a : b;', 'smoothstep(0.25, 0.75, fc)']) {
  assert.ok(src.includes(line), `page GLSL changed, update this check: ${line}`);
}

function hexOffset([px, py], s) {
  const r = [s, SQ3 * s], h = [r[0] / 2, r[1] / 2];
  const a = [mod(px, r[0]) - h[0], mod(py, r[1]) - h[1]];
  const b = [mod(px - h[0], r[0]) - h[0], mod(py - h[1], r[1]) - h[1]];
  if (DROP_B) return a;
  return a[0] ** 2 + a[1] ** 2 < b[0] ** 2 + b[1] ** 2 ? a : b;
}
// GLSL grids are centred on h, so lattice points sit at h + i*(s,0) + j*(s/2, s*sqrt3/2).
function bruteOffset([px, py], s) {
  let best = null;
  const j0 = Math.round((py - (SQ3 * s) / 2) / (SQ3 * s / 2));
  for (let j = j0 - 3; j <= j0 + 3; j++) {
    const i0 = Math.round((px - s / 2 - j * s / 2) / s);
    for (let i = i0 - 3; i <= i0 + 3; i++) {
      const lx = s / 2 + i * s + j * s / 2, ly = (SQ3 * s) / 2 + j * (SQ3 * s) / 2;
      const o = [px - lx, py - ly];
      if (!best || o[0] ** 2 + o[1] ** 2 < best[0] ** 2 + best[1] ** 2) best = o;
    }
  }
  return best;
}

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const s = 0.26;
let maxLen = 0;
for (let n = 0; n < 20000; n++) {
  const p = [(rand() - 0.5) * 6, (rand() - 0.5) * 6];
  const got = hexOffset(p, s), want = bruteOffset(p, s);
  const gl = Math.hypot(...got), wl = Math.hypot(...want);
  assert.ok(Math.abs(gl - wl) < 1e-9, `p=${p}: offset ${gl} vs nearest ${wl}`);
  maxLen = Math.max(maxLen, gl);
}
// Farthest any point can be from a hexagonal-grid point is the circumradius s/sqrt(3).
assert.ok(maxLen <= s / SQ3 + 1e-9 && maxLen > 0.97 * s / SQ3, `max offset ${maxLen}, expected ~${s / SQ3}`);
console.log(`hexOffset matches brute force on 20000 points; max offset ${maxLen.toFixed(5)} (circumradius ${(s / SQ3).toFixed(5)})`);

const smoothstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
assert.equal(smoothstep(0.25, 0.75, 0.2), 0);
console.log('no spikes below the critical field (0.25) ok');
