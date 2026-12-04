// Known-answer check for index.html: the surface normal must be computed once, per pixel, and the
// vertex shader must not compute one the fragment shader throws away.
//
// The vertex hook used to replace beginnormal_vertex with `vec3 objectNormal = ferroNormal(position.xz)`.
// That is four ferroHeight evaluations -- each a hex-lattice lookup plus the field -- on every vertex of
// a RingGeometry(0.0005, POOL_R, 640, 360), which is 641 x 361 = 231,401 vertices, every frame. The
// result reached the fragment shader as vNormal, where normal_fragment_begin assigns it to `normal` and
// the page's own fragment hook overwrites `normal` on the next line.
//
// Removing it is only safe while vNormal has exactly one reader. This check pins that against the real
// r170 module, so an upgrade that adds another one fails here rather than quietly lighting the fluid
// with a flat normal:
//
//  1. Every r170 chunk that reads vNormal is accounted for, and the only fragment-side reader is
//     normal_fragment_begin. The chunks needing USE_TANGENT or a normal map do not apply: this material
//     sets neither.
//  2. The page's fragment hook still replaces `normal` immediately after that include, and still sets
//     nonPerturbedNormal -- which is what clearcoat reads, and clearcoat is on here.
//  3. The vertex shader no longer calls ferroNormal, and still displaces and passes vFerroXZ.
//  4. The geometry's own normals, which the stock chunk now uses, really are the up vector -- so if the
//     fragment hook ever fails to apply, the fluid is lit flat rather than randomly.
//
// Usage, from checks/: node normal-check.mjs [--control]
// --control puts the vertex-side ferroNormal back and must fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from './vendor/three.module.js';

const src = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const three = readFileSync(new URL('./vendor/three.module.js', import.meta.url), 'utf8');
const control = process.argv.includes('--control');

// Strip comments: the comment that replaced the vertex hook quotes it, so matching the raw file finds
// its own explanation and reports the fault it documents.
let code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
if (control) {
  code = code.replace(
    "  sh.vertexShader = FERRO_GLSL + sh.vertexShader\n",
    "  sh.vertexShader = FERRO_GLSL + sh.vertexShader\n    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = ferroNormal(position.xz);')\n",
  );
}

/* ---------- 1: who reads vNormal in r170 ---------- */
const chunks = [...three.matchAll(/var (\w+) = "((?:[^"\\]|\\.)*)";/g)]
  .filter((m) => /\bvNormal\b/.test(m[2].replace(/vNormalMapUv/g, '')))
  .map((m) => m[1]);
// declarations, the vertex write, and the one fragment read
const expected = ['normal_fragment_begin', 'normal_pars_fragment', 'normal_pars_vertex', 'normal_vertex'];
assert.deepEqual(chunks.sort(), expected.sort(), `r170's vNormal readers have changed: ${chunks.join(', ')}. Re-derive whether the vertex normal can be dropped.`);
const nfb = three.match(/var normal_fragment_begin = "((?:[^"\\]|\\.)*)";/)[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t');
const nfbReads = nfb.split('\n').filter((l) => /\bvNormal\b/.test(l.replace(/vNormalMapUv/g, '')));
assert.deepEqual(nfbReads.map((l) => l.trim()), ['vec3 normal = normalize( vNormal );'], `normal_fragment_begin reads vNormal in more than the one place: ${nfbReads.join(' | ')}`);
// The other vNormal uses in normal_vertex are behind USE_TANGENT, which needs a tangent attribute.
assert.ok(!/USE_TANGENT/.test(code) && !/\.tangent/.test(code), 'the page now uses tangents, so vNormal has a second reader via vBitangent');
assert.ok(!/normalMap/.test(code), 'the page now uses a normal map, so normal_fragment_maps reads the interpolated normal');
console.log('r170 ok: vNormal is written once and read once, by normal_fragment_begin');

/* ---------- 2: the fragment hook still owns the normal ---------- */
const fragHook = "    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\\nnormal = normalize((viewMatrix * vec4(ferroNormal(vFerroXZ), 0.0)).xyz);\\nnonPerturbedNormal = normal;');";
assert.ok(code.includes(fragHook), 'the fragment hook that computes the normal per pixel is gone or changed; without it the fluid is lit flat');
assert.ok(/clearcoat: 1/.test(code), 'clearcoat is off, so the nonPerturbedNormal assignment may no longer be needed -- re-read the hook');
console.log('page ok: the fragment hook replaces normal right after the include, and sets nonPerturbedNormal for clearcoat');

/* ---------- 3: the vertex shader does no normal work ---------- */
const vertBlock = code.slice(code.indexOf('sh.vertexShader = FERRO_GLSL'), code.indexOf('sh.fragmentShader = FERRO_GLSL'));
assert.ok(!vertBlock.includes('ferroNormal'), 'the vertex shader computes ferroNormal again; the fragment shader overwrites it, so it is 4 ferroHeight calls per vertex for nothing');
assert.ok(!vertBlock.includes('beginnormal_vertex'), 'the vertex hook replaces beginnormal_vertex again');
assert.ok(vertBlock.includes('ferroHeight(position.xz)'), 'the vertex shader no longer displaces the surface');
assert.ok(vertBlock.includes('vFerroXZ = position.xz;'), 'the vertex shader no longer passes vFerroXZ, which the fragment normal needs');
console.log('vertex ok: it displaces and passes vFerroXZ, and computes no normal');

/* ---------- 4: what the stock chunk now supplies, and what it saves ---------- */
const geoM = code.match(/new THREE\.RingGeometry\(([\d.]+), POOL_R, (\d+), (\d+)\)/);
assert.ok(geoM, 'the pool is no longer a RingGeometry in the form this check reads');
const poolR = Number(code.match(/const POOL_R = ([\d.]+)/)[1]);
const geo = new THREE.RingGeometry(Number(geoM[1]), poolR, Number(geoM[2]), Number(geoM[3]));
geo.rotateX(-Math.PI / 2);
const nor = geo.getAttribute('normal');
let worst = 0;
for (let i = 0; i < nor.count; i++) {
  worst = Math.max(worst, Math.hypot(nor.getX(i), nor.getY(i) - 1, nor.getZ(i)));
}
assert.ok(worst < 1e-6, `the geometry's own normals are not the up vector (worst deviation ${worst.toExponential(2)}), so dropping the vertex hook changes the fallback`);
const saved = nor.count * 4;
console.log(`geometry ok: all ${nor.count} normals are +Y after the rotate (worst deviation ${worst.toExponential(2)})`);
console.log(`\nsaving: ${saved.toLocaleString('en-US')} ferroHeight evaluations a frame (${nor.count.toLocaleString('en-US')} vertices x 4), which were computed and then overwritten`);
console.log('ferrofluid normal-check: all passed');
