// Known-answer check for index.html: hexOffset (copied from its GLSL) must return the offset to the
// nearest point of a hexagonal grid with spacing s. Compared against brute force over the true lattice
// i*(s,0) + j*(s/2, s*sqrt(3)/2). Also: spikes stay flat below the critical field, and the spike
// profile has died out by the time it reaches its own cell's edge, so the per-cell jitter and wob
// cannot leave a shimmering seam along the grid (check 3).
// --control      uses one rectangular grid only, which must fail check 1.
// --control-seam puts the old profile width back, which must fail check 3.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SQ3 = Math.sqrt(3);
const mod = (x, y) => x - y * Math.floor(x / y);   // GLSL mod, not JS %
const fract = (x) => x - Math.floor(x);
const DROP_B = process.argv.includes('--control');  // control: use one rectangular grid only, must fail
const OLD_CUT = process.argv.includes('--control-seam');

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

// 3. No seam along the grid. jitter and wob are hashes of the cell, so they jump wherever the nearest
//    lattice point changes. The profile must therefore already be zero on the whole cell boundary.
//    The Voronoi cell here is a hexagon of inradius s/2 (proved below), so the profile's width has to
//    be s * 0.5 or less. At 0.56 the profile was still 0.107 on the nearest edge, which read as a
//    shimmering line: 16.8 degrees of normal swing between neighbouring pixels, moving with wob.
const CUT = OLD_CUT ? 0.56 : Number(/length\(off\) \/ \(uSpacing \* ([\d.]+)\)/.exec(src)?.[1] ?? NaN);
assert.ok(Number.isFinite(CUT), 'the spike profile width was not found in the page');
const SPIKE_LINE = 'float spike = uSpike * rise * prof * prof * jitter * wob * (0.6 + 0.4 * min(fc, 1.5));';
assert.ok(src.includes(SPIKE_LINE), `page GLSL changed, update this check: ${SPIKE_LINE}`);

// The hexagon's inradius, from the lattice itself rather than from the formula: the smallest distance
// at which a point is equally far from two lattice points is half the nearest-neighbour spacing.
{
  let minBoundary = Infinity;
  for (let n = 0; n < 200000; n++) {
    const p = [(rand() - 0.5) * 4, (rand() - 0.5) * 4];
    const o = hexOffset(p, s);
    const r = [s, SQ3 * s], h = [r[0] / 2, r[1] / 2];
    const a = [mod(p[0], r[0]) - h[0], mod(p[1], r[1]) - h[1]];
    const b = [mod(p[0] - h[0], r[0]) - h[0], mod(p[1] - h[1], r[1]) - h[1]];
    const la = Math.hypot(...a), lb = Math.hypot(...b);
    if (Math.abs(la - lb) < 1e-4) minBoundary = Math.min(minBoundary, Math.hypot(...o));
  }
  assert.ok(Math.abs(minBoundary - s / 2) < 2e-3, `nearest cell boundary at ${minBoundary}, expected ${s / 2}`);
  // Skipped under --control-seam, so that the seam measurement below is what has to catch the old
  // value. Asserting the constant alone would prove only that the constant is the one I wrote.
  if (!OLD_CUT) {
    assert.ok(CUT <= 0.5 + 1e-9, `spike profile is ${CUT} x spacing wide, so it is still ${(1 - 0.5 / CUT).toFixed(3)} of full height on the nearest cell edge; it must reach 0 by 0.5`);
  }
  console.log(`cell boundary ok: nearest edge at ${minBoundary.toFixed(5)} (inradius ${(s / 2).toFixed(5)}), profile width ${CUT} x spacing`);
}

// Measured, not just argued: walk the surface and look for a step no smooth surface could make, and
// for the normal flipping between neighbouring pixels. ferroHeight and ferroNormal mirror the page.
{
  function fHash([px, py]) {
    let q = [fract(px * 0.1031), fract(py * 0.1031), fract(px * 0.1031)];
    const d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33);
    q = [q[0] + d, q[1] + d, q[2] + d];
    return fract((q[0] + q[1]) * q[2]);
  }
  const POOL_R = Number(/const POOL_R = ([\d.]+);/.exec(src)?.[1] ?? NaN);
  assert.ok(Number.isFinite(POOL_R), 'POOL_R not found in the page');
  const field = (p) => 1.0 * Math.exp(-(p[0] ** 2 + p[1] ** 2) / 1.3);   // magnet at the centre, full strength
  const SPIKE = 0.22;
  const height = (p, time) => {
    const rim = 1 - smoothstep(POOL_R - 0.5, POOL_R - 0.05, Math.hypot(...p));
    const off = hexOffset(p, s);
    const c = [Math.floor((p[0] - off[0]) * 200 + 0.5), Math.floor((p[1] - off[1]) * 200 + 0.5)];
    const fc = field([p[0] - off[0], p[1] - off[1]]);
    const prof = Math.max(0, 1 - Math.hypot(...off) / (s * CUT));
    const jitter = 0.85 + 0.3 * fHash(c);
    const wob = 1 + 0.05 * Math.sin(time * 3 + fHash([c[0] + 7, c[1] + 7]) * 6.2832);
    const spike = SPIKE * smoothstep(0.25, 0.75, fc) * prof * prof * jitter * wob * (0.6 + 0.4 * Math.min(fc, 1.5));
    return (0.32 * field(p) + spike) * rim;
  };
  const cellOf = (p) => { const o = hexOffset(p, s); return `${Math.floor((p[0] - o[0]) * 200 + 0.5)},${Math.floor((p[1] - o[1]) * 200 + 0.5)}`; };
  // Walk the surface and look only at the places that matter: where the step crosses from one cell to
  // the next. Crossing must not change the height. Everywhere else the surface is allowed to be as
  // steep as it likes -- a spike tip swings the normal tens of degrees between pixels, which is a
  // spike, not a defect, so a blanket "normal must not swing" test would measure the wrong thing.
  let worstCross = 0, crossings = 0, peak = 0, worstAnywhere = 0;
  const e = 1e-5;
  for (const time of [0, 1.047]) {
    for (let i = 0; i < 160; i++) {
      const y = -1.1 + (2.2 * i) / 159;
      const dx = 0.0002;
      let px = -1.1, pc = cellOf([px, y]);
      for (let j = 1; j <= 11000; j++) {
        const x = -1.1 + j * dx;
        const c2 = cellOf([x, y]);
        peak = Math.max(peak, height([x, y], time));
        worstAnywhere = Math.max(worstAnywhere, Math.abs(height([x, y], time) - height([px, y], time)));
        if (c2 !== pc) {
          // Bisect down to the boundary itself, then measure the height 1e-5 either side of it.
          let lo = px, hi = x;
          for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (cellOf([m, y]) === pc) lo = m; else hi = m; }
          const mid = (lo + hi) / 2;
          crossings++;
          worstCross = Math.max(worstCross, Math.abs(height([mid + e, y], time) - height([mid - e, y], time)));
        }
        px = x; pc = c2;
      }
    }
  }
  // Across 2e-5 the smooth part of the surface moves about 1e-5. The old profile stepped 1.34e-3 here.
  assert.ok(crossings > 3000, `only ${crossings} cell crossings sampled, too few to trust`);
  assert.ok(peak > 0.4, `spikes are only ${peak.toFixed(4)} high, so this probe is not reaching them`);
  assert.ok(worstCross < 5e-5, `the height jumps ${worstCross.toExponential(3)} across a cell boundary: a seam the per-cell wob will make shimmer`);
  console.log(`no seam ok: ${crossings} cell crossings, worst height jump across one ${worstCross.toExponential(2)} ` +
    `(largest step anywhere ${worstAnywhere.toExponential(2)}), spikes ${peak.toFixed(4)} high`);
}
