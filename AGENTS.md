# ThreeJSFerrofluid Repository Instructions

## Scope

ThreeJSFerrofluid is a single static page, `index.html`, plus four files in `textures/` (three table textures and one HDR light), with no build step. Its runtime is three.js r170 (ES modules from jsDelivr through an import map, pinned to an exact version) and Google Fonts. Do not add a framework, bundler, backend or analytics unless the project owner explicitly asks.

## Behavior contracts

- The liquid's shape and its per-pixel normals come from the same GLSL function, `ferroHeight`, injected with `onBeforeCompile`. Change it in one place only (`FERRO_GLSL`).
- The normal is computed in the **fragment** shader only. Do not hook `beginnormal_vertex`: `vNormal`'s single reader in r170 is `normal_fragment_begin`, and the fragment hook overwrites `normal` immediately after it, so a vertex normal is 4 `ferroHeight` calls per vertex — 925,604 a frame — thrown away. `nonPerturbedNormal` must be assigned alongside it, because that is what clearcoat reads and clearcoat is on.
- `hexOffset` must return the offset to the nearest point of a hexagonal grid. No offset may exceed the circumradius `spacing / √3`.
- No spikes below the critical field: spike height is multiplied by `smoothstep(0.25, 0.75, field)`.
- A spike must reach zero height at its own cell's edge. `jitter` and `wob` are hashes of the cell, so they jump where the nearest lattice point changes; anything still standing there is a seam that `wob` makes shimmer. The Voronoi cell of a hexagonal grid of spacing `s` is a hexagon of inradius `s * 0.5`, so the profile width is `uSpacing * 0.5` and no larger. Squaring `prof` keeps the slope, and so the normal, continuous across the edge too.
- The magnet follows the pointer within 2.0 units of the centre, circles near the centre when idle, and drops lower while pressed (pointer or Space).
- The table textures load from `textures/hardwood2_diffuse.jpg`, `_bump.jpg` and `_roughness.jpg` by relative path; keep them next to `index.html`.
- The light is Poly Haven's Poly Haven Studio HDRI (CC0), stored as base64 text in `textures/poly_haven_studio_1k.hdr.b64.txt`. The page fetches it, decodes it to bytes and loads it with `RGBELoader` from a blob URL; it is both `scene.environment` and the blurred background. No `RoomEnvironment`.
- The shadow light points from the HDR's brightest ceiling lamp (`LAMP`). If the HDR changes, find the new direction with `checks/hdr-check.mjs` and update `LAMP`.
- Shadow softness comes from `PCFSoftShadowMap`'s own fixed one-texel kernel. Do not set `shadow.radius` on the key light: r170 ignores it under that filter. Widening the shadows means changing `shadowMap.type`, which changes the approved look.
- The hamburger button opens and closes the settings with correct `aria-expanded`.
- `prefers-reduced-motion` stops the wobble and the idle circling.
- When WebGL is unavailable, the page shows the `#nogl` message instead of a blank screen.
- The owner approved the current look on 2026-11-11. Change it only when asked, one part at a time.

## Verification

Syntax-check the module script before committing:

```sh
awk '/<script type="module">/{f=1;next}/<\/script>/{f=0}f' index.html > /tmp/ferrofluid-check.mjs && node --check /tmp/ferrofluid-check.mjs
```

The Node checks in `checks/` need three.js r170 in `checks/vendor/` (ignored by Git). From `checks/`, fetch it once:

```sh
mkdir -p vendor
curl -sSfL https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js -o vendor/three.module.js
curl -sSfL https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/RGBELoader.js | sed "s#from 'three'#from './three.module.js'#" > vendor/RGBELoader.js
```

Then run each check and its control from `checks/`. Each check reads `../index.html` or `../textures/`:

```sh
node lattice-check.mjs                   # exit 0: hexOffset matches a brute-force nearest-lattice search; no spikes below the critical field; no height jump across a cell boundary
node lattice-check.mjs --control         # exit 1: a single rectangular grid must fail
node lattice-check.mjs --control-seam    # exit 1: the old 0.56 profile width put back, so the height jumps at every cell edge
node hdr-check.mjs                  # exit 0: the HDR text decodes to a 2:1 image; prints the lamp direction
node hdr-check.mjs --control        # exit 1: the same bytes without the Radiance header must fail
node normal-check.mjs               # exit 0: vNormal has one reader in r170, the fragment hook owns the normal, the vertex shader computes none
node normal-check.mjs --control     # exit 1: the vertex-side ferroNormal put back
```

`lattice-check.mjs` mirrors the page's GLSL `hexOffset`, `ferroHeight` and `ferroNormal` in JavaScript and stops if the page no longer has those exact lines; if any of them changes, update both. It reads the profile width and `POOL_R` out of the page rather than repeating them. Check 3 measures the height only where a sample step crosses from one cell to the next, bisecting down to the boundary first: away from a boundary the surface is allowed to be arbitrarily steep, because a spike tip legitimately swings the normal tens of degrees between neighbouring pixels. `hdr-check.mjs` also takes the text path and the original Poly Haven `.hdr` to confirm they match byte for byte.

A shader or WebGL error does not show up in these checks. It only appears in the browser console, so serve the folder (`python3 -m http.server`) and ask the owner to confirm the render. Do not use browser automation, screenshots, recordings or traces unless the project owner explicitly authorizes that exact action in the current request.

## Repository safety

- Use `SUDARSHANCHAUDHARI <sunny.sudarshan@gmail.com>` for Git operations.
- Stage files explicitly; do not use `git add .`.
- Never commit `.env*`, credentials, private keys, host-local state, or generated caches.
- This repository is **public**: the project owner approved public visibility on 2026-12-04. Everything committed here is world-readable, so never add anything that should not be.
- Do not add GitHub Actions workflows.

## Open code-review findings (2026-11-12)

Found by reading the code on 2026-11-12; nothing has been fixed. Parked until the owner finishes his manual test. Fix only what he confirms on screen. "Verified" means checked in the code and r170 source; the rest are reviewer findings or suspicions not yet seen in a browser.

- ~~Flicker, medium (verified): spike profile reaches 0.56 x spacing but a hex cell edge is 0.5 x spacing, so height jumps at every edge and per-cell `wob` makes thin lines shimmer. Fix: falloff that reaches 0 at 0.5 x spacing.~~ **Fixed 2026-12-04, still to be confirmed on screen.** Reproduced first: at 0.56 the height jumped 1.5e-3 across a cell boundary, 320 times the 4.8e-6 the smooth surface moves over the same 2e-5, and the jump moved with `wob`. The profile width is now `0.5`, which reaches zero on the whole boundary. Covered by check 3 in `checks/lattice-check.mjs`, with `--control-seam`. The maths is settled; whether the shimmer is gone **on screen** is not, because these checks never rasterise anything — the owner still needs to look.
- Flicker (suspicion): sub-pixel spike tips sparkle (roughness 0.12, clearcoat 0.04); dish lip may get shadow acne (no `normalBias`).
- ~~Improvement: vertex shader computes `ferroNormal` for ~231k vertices every frame, then the fragment shader overwrites the normal.~~ **Fixed 2026-12-04, after confirming it is safe in r170.** The vertex hook no longer replaces `beginnormal_vertex`, which removes **925,604 `ferroHeight` evaluations a frame** (231,401 vertices × 4) that were computed and discarded. Safe because `vNormal` has exactly one reader in r170 — `normal_fragment_begin`'s `vec3 normal = normalize( vNormal );` — and the page's fragment hook replaces `normal` on the next line; the `USE_TANGENT` and normal-map readers do not apply here. The stock chunk now supplies the geometry's own normals, which are +Y to 6.1e-17 after the `rotateX`. Covered by `checks/normal-check.mjs`, with `--control`, which pins the r170 reader set so an upgrade that adds one fails the check.
- ~~Low (verified): `shadow.radius` does nothing with `PCFSoftShadowMap` in r170; the soft branch never reads `shadowRadius`.~~ **Fixed 2026-12-04.** Confirmed in the r170 shader: `getShadow`'s `SHADOWMAP_TYPE_PCF_SOFT` branch uses a bare `texelSize` and never reads `shadowRadius`, which appears only in the `SHADOWMAP_TYPE_PCF` branch. The dead line was deleted and a comment left in its place.
- ~~Low: `RGBELoader().load` has no onError, so a failed HDR shows no message and the blob URL is never revoked.~~ **Fixed 2026-12-04.** The fetch's own `.catch` cannot see a loader failure, so a bad decode was silent and the blob URL leaked. The handler revokes the URL and says the fluid will not mirror the room.
