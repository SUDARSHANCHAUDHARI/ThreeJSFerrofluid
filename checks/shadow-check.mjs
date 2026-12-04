// Known-answer check for index.html: the key light's shadow.normalBias must stay at the texel ratio it
// was derived from, so that changing the shadow map size or the shadow camera extents cannot silently
// leave the bias at a value that no longer matches a texel.
//
// Why there is a bias at all. shadow.bias is a flat depth offset. The depth error that produces shadow
// acne is not flat: it grows with the surface slope, because on a glancing surface one shadow texel
// spans a long stretch of depth and the depth stored for the texel centre is wrong for the rest of it.
// The dish lip curves through every angle relative to LAMP, so it passes through the glancing case.
// normalBias is the fix for that half: it offsets the shadow lookup along the surface normal, in WORLD
// units, before the depth compare, by a distance that does not depend on the angle. It does not replace
// bias -- the two pay for different errors -- so this check pins both.
//
// Where 0.0125 comes from, and why it is not a number picked by eye. Because the offset is in world
// units, the only correct way to choose it is as a multiple of the world size of one shadow texel:
//
//     texel = shadow camera width / mapSize = 10 / 2048 = 0.0048828 m
//
// The sibling page ThreeJSIceBreak already ships a working sun.shadow.normalBias = 0.02 with a 16 m
// shadow camera at 2048, i.e. 16 / 2048 = 0.0078125 m a texel, i.e. 2.56 texels. Rescaling that proven
// ratio by the only quantity that differs -- the world texel size -- gives 0.0048828 * 2.56 = 0.0125.
// 2.56 texels is above the sqrt(2) that bare 45-degree slope error needs, which is appropriate here
// because this page uses PCFSoftShadowMap, whose kernel samples a one-texel neighbourhood and so
// widens the effective footprint past the single texel that the sqrt(2) figure assumes.
//
// That makes TEXEL_RATIO, not the 0.0125, the thing worth pinning. This check therefore reads mapSize,
// the shadow camera extents and normalBias out of the page and recomputes the product, so raising the
// map size to 4096 or tightening the camera to +-4 fails here until the bias is rescaled -- which is
// exactly the mistake a hardcoded 0.0125 would not catch.
//
// Nothing here is rasterised. These assertions cannot tell anyone whether the dish lip looks clean;
// only the owner looking at the page can. They can tell him the number still follows its derivation.
//
// Usage, from checks/: node shadow-check.mjs [--control]
// --control deletes the normalBias line from the source it read (the file on disk is not touched) and
// must fail, so a page that loses the line cannot pass this check.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The ratio ThreeJSIceBreak's working normalBias works out to: 0.02 / (16 / 2048).
const TEXEL_RATIO = 2.56;
// 2% of the target. Wide enough that the literal in the page may be rounded to two significant
// figures, far too narrow to admit a changed mapSize or camera extent: the smallest plausible change
// to either moves the target by 10% or more.
const TOLERANCE = 0.02;

const src = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const control = process.argv.includes('--control');

// Strip comments first. The comment above the fix quotes its own derivation, including the literals
// "normalBias = 0.02" and "10 / 2048", so matching the raw file finds the explanation instead of the
// code and would report a pass off prose.
let code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
if (control) {
  const line = code.match(/^.*key\.shadow\.normalBias.*\n/m);
  assert.ok(line, '--control found no normalBias line to remove; the check it is meant to break is already gone');
  code = code.replace(line[0], '');
}

/* ---------- 1: what the page actually sets ---------- */
const mapM = code.match(/key\.shadow\.mapSize\.set\(\s*(\d+)\s*,\s*(\d+)\s*\)/);
assert.ok(mapM, 'key.shadow.mapSize.set(w, h) is gone or written in a form this check cannot read; the texel size cannot be derived without it');
const [mapX, mapY] = [Number(mapM[1]), Number(mapM[2])];

// Parse the camera extents from the assignment chain rather than assuming the chained form, so the
// check survives the four being split onto their own lines.
const extents = {};
for (const raw of code.split('\n')) {
  if (!raw.includes('key.shadow.camera.')) continue;
  const parts = raw.trim().replace(/;\s*$/, '').split('=').map((s) => s.trim());
  const value = Number(parts.pop());
  if (!Number.isFinite(value)) continue;
  for (const target of parts) {
    const m = target.match(/^key\.shadow\.camera\.(\w+)$/);
    if (m) extents[m[1]] = value;
  }
}
for (const side of ['left', 'right', 'top', 'bottom']) {
  assert.ok(Number.isFinite(extents[side]), `key.shadow.camera.${side} is not set to a literal number, so the shadow camera's world size is unknown and the bias cannot be checked against it`);
}

const nbM = code.match(/key\.shadow\.normalBias\s*=\s*(-?[\d.eE+]+)/);
assert.ok(nbM, 'key.shadow.normalBias is not set. shadow.bias is a flat depth offset and cannot pay for depth error that grows with the slope, so without normalBias the dish lip can show slope-dependent shadow acne');
const normalBias = Number(nbM[1]);

/* ---------- 2: normalBias still is the derived multiple of a texel ---------- */
const width = extents.right - extents.left;
const height = extents.top - extents.bottom;
assert.ok(width > 0 && height > 0, `the shadow camera extents are inverted or empty (${width} x ${height} m), so there is no texel size to scale the bias by`);
const texelX = width / mapX;
const texelY = height / mapY;
assert.ok(Math.abs(texelX - texelY) < 1e-12, `a shadow texel is no longer square (${texelX} m across, ${texelY} m down), so "the" world texel size no longer exists and the single-number derivation of normalBias has to be redone`);

const texel = texelX;
const expected = texel * TEXEL_RATIO;
const off = Math.abs(normalBias - expected);
assert.ok(
  off <= expected * TOLERANCE,
  `normalBias is ${normalBias} but this shadow setup makes one texel ${texel.toFixed(7)} m (${width} m camera / ${mapX}), `
  + `so the derived value is ${texel.toFixed(7)} x ${TEXEL_RATIO} = ${expected.toFixed(7)} -- off by ${off.toExponential(2)}. `
  + `normalBias is a world-space offset, so it does not survive a change to mapSize or the camera extents: rescale it instead of keeping the old number.`,
);
console.log(`texel ok: ${width} m camera / ${mapX} = ${texel.toFixed(7)} m a shadow texel`);
console.log(`bias ok: normalBias ${normalBias} = ${(normalBias / texel).toFixed(3)} texels (derived target ${expected.toFixed(7)}, i.e. ${TEXEL_RATIO} texels)`);

/* ---------- 3: normalBias did not replace bias, and the kernel is still the one assumed ---------- */
const biasM = code.match(/key\.shadow\.bias\s*=\s*(-?[\d.eE+]+)/);
assert.ok(biasM, 'key.shadow.bias is gone. normalBias does not replace it: the normal offset fixes slope-dependent error, the depth offset fixes the flat residue, and this page needs both');
assert.ok(Number(biasM[1]) < 0, `key.shadow.bias is ${biasM[1]}; a directional light's depth bias has to be negative to push the stored depth away from the light`);
console.log(`bias ok: shadow.bias ${biasM[1]} is still set alongside normalBias`);

assert.ok(
  /shadowMap\.type\s*=\s*THREE\.PCFSoftShadowMap/.test(code),
  'the shadow filter is no longer PCFSoftShadowMap. The 2.56-texel ratio is above the sqrt(2) that bare slope error needs because that filter samples a one-texel neighbourhood and widens the footprint; under another filter the ratio has to be re-derived',
);
console.log('filter ok: PCFSoftShadowMap, whose one-texel kernel is what justifies 2.56 rather than sqrt(2)');

assert.ok(
  normalBias > Math.SQRT2 * texel,
  `normalBias ${normalBias} is below sqrt(2) texels (${(Math.SQRT2 * texel).toFixed(7)} m), the minimum a 45-degree slope needs before PCFSoftShadowMap's kernel is even taken into account`,
);
console.log(`floor ok: ${normalBias} is above the sqrt(2) texels (${(Math.SQRT2 * texel).toFixed(7)} m) that a bare 45-degree slope needs`);

console.log('\nnot rasterised: this proves the number still follows its derivation, not that the dish lip looks clean. That needs the owner to look at the page.');
console.log('ferrofluid shadow-check: all passed');
