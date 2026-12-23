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
- `key.shadow.normalBias` is a world-space offset, so it is defined as `2.56 * (shadow camera width / mapSize)` and not as a fixed number. Change `mapSize` or the shadow camera extents and the bias must be rescaled in the same commit; `checks/shadow-check.mjs` fails until it is. Keep `shadow.bias` too — the depth offset and the normal offset pay for different errors.
- The hamburger button opens and closes the settings with correct `aria-expanded`.
- `prefers-reduced-motion` stops the wobble and the idle circling.
- When WebGL is unavailable, the page shows the `#nogl` message instead of a blank screen.
- The owner approved the look on 2026-11-11. Change it only when asked, one part at a time. The rendering changes of 2026-12-04 (spike seam, dish shadow bias) have not been confirmed on screen, and approval of the changed page is pending.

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
node shadow-check.mjs               # exit 0: shadow.normalBias is still 2.56 world texels, bias is still set, the filter is still PCFSoftShadowMap
node shadow-check.mjs --control      # exit 1: the normalBias line removed from the source it read
```

`lattice-check.mjs` mirrors the page's GLSL `hexOffset`, `ferroHeight` and `ferroNormal` in JavaScript and stops if the page no longer has those exact lines; if any of them changes, update both. It reads the profile width and `POOL_R` out of the page rather than repeating them. Check 3 measures the height only where a sample step crosses from one cell to the next, bisecting down to the boundary first: away from a boundary the surface is allowed to be arbitrarily steep, because a spike tip legitimately swings the normal tens of degrees between neighbouring pixels. `hdr-check.mjs` also takes the text path and the original Poly Haven `.hdr` to confirm they match byte for byte. `shadow-check.mjs` needs no vendor copy of three.js: it reads `mapSize`, the shadow camera extents and `normalBias` out of the page and recomputes `cameraWidth / mapSize * 2.56`, so changing the map size or the camera extents without rescaling the bias fails there rather than going unnoticed. All of these checks strip comments before matching, because the comments quote the code they explain.

A shader or WebGL error does not show up in these checks. It only appears in the browser console, so serve the folder (`python3 -m http.server -b 127.0.0.1`) and ask the owner to confirm the render. The bind address is not optional: `http.server` listens on every interface by default and serves dot-directories, so without it anyone on the same network can read the whole repository folder, generated local state and caches included. Do not use browser automation, screenshots, recordings or traces unless the project owner explicitly authorizes that exact action in the current request.

## Repository safety

- Use `SUDARSHANCHAUDHARI <sunny.sudarshan@gmail.com>` for Git operations.
- Stage files explicitly; do not use `git add .`.
- Never commit `.env*`, credentials, private keys, host-local state, or generated caches.
- This repository is **public**: the project owner approved public visibility on 2026-12-04. Everything committed here is world-readable, so never add anything that should not be.
- Do not add GitHub Actions workflows.

## Open code-review findings (2026-11-12)

Found by reading the code on 2026-11-12. An item marked fixed has been confirmed in the code and, where stated, by a check in `checks/`. No check rasterises anything, so how the page looks still has to be confirmed on screen. "Verified" means checked in the code and r170 source; the rest are reviewer findings or suspicions.

- ~~Flicker, medium (verified): spike profile reaches 0.56 x spacing but a hex cell edge is 0.5 x spacing, so height jumps at every edge and per-cell `wob` makes thin lines shimmer. Fix: falloff that reaches 0 at 0.5 x spacing.~~ **Fixed 2026-12-04, still to be confirmed on screen.** Reproduced first: at 0.56 the height jumped 1.5e-3 across a cell boundary, 320 times the 4.8e-6 the smooth surface moves over the same 2e-5, and the jump moved with `wob`. The profile width is now `0.5`, which reaches zero on the whole boundary. Covered by check 3 in `checks/lattice-check.mjs`, with `--control-seam`. The maths is settled; whether the shimmer is gone **on screen** is not, because these checks never rasterise anything — the owner still needs to look.
- Flicker (suspicion), split in two on 2026-12-04 because the halves need different evidence:
  - ~~dish lip may get shadow acne (no `normalBias`).~~ **Fixed 2026-12-04, not confirmed on screen.** `shadow.bias = -0.0004` was the only bias set, and a flat depth offset cannot pay for depth error that grows with the slope: on the glancing parts of the dish lip one shadow texel spans a long stretch of depth, so the depth stored for the texel centre is wrong for the rest of it. `normalBias` offsets the shadow lookup along the surface normal in **world** units before the depth compare, which is why it fixes the slope half and why `bias` does not — and why it has to scale with the world size of a texel. Derivation, not a value picked by eye: one texel here is `10 / 2048 = 0.0048828 m` (the shadow camera is `±5`, so 10 m wide, at `mapSize` 2048). The sibling repo ThreeJSIceBreak already ships a working `sun.shadow.normalBias = 0.02` with a 16 m shadow camera at 2048, i.e. `0.0078125 m` a texel, i.e. **2.56 texels**; rescaling that proven ratio by the only quantity that differs gives `0.0048828 * 2.56 = 0.0125`, so `key.shadow.normalBias = 0.0125`. 2.56 texels is above the `sqrt(2)` that bare 45-degree slope error needs, which is appropriate because this page uses `PCFSoftShadowMap`, whose kernel samples a one-texel neighbourhood and so widens the effective footprint past the single texel `sqrt(2)` assumes. Covered by `checks/shadow-check.mjs`, with `--control`, which recomputes the ratio from the page so a changed `mapSize` or camera extent fails until the bias is rescaled. Whether the lip ever showed acne, and whether it is clean now, is **not** settled: nothing here rasterises anything, and no browser, screenshot or trace was used — the owner still needs to look.
  - **Still open, not established (looked at 2026-12-23):** spike tips may sparkle (roughness 0.12, clearcoat 0.04). Nothing was changed. What the code shows: a tip is a sharp cone, not a rounded one (`prof * prof` has a slope of about `4 * uSpike / uSpacing`, 6.9 at the defaults, so the normal reverses across the apex within a pixel or so). But the usual cure is already in place: r170 adds the screen-space change of `nonPerturbedNormal` to both `roughness` and `clearcoatRoughness`, and the fragment hook sets `nonPerturbedNormal` to its own per-pixel normal, so both lobes are already widened where the normal turns fast, to about 1 at the apex. Only the apex is near pixel size; a spike itself is tens of pixels wide. So low roughness alone is not a shown cause. To settle it, someone has to hold the magnet still and watch the very tips, at device pixel ratio 1, for single pixels flashing from frame to frame (the 5% `wob` also moves highlights on purpose).
- ~~Improvement: vertex shader computes `ferroNormal` for ~231k vertices every frame, then the fragment shader overwrites the normal.~~ **Fixed 2026-12-04, after confirming it is safe in r170.** The vertex hook no longer replaces `beginnormal_vertex`, which removes **925,604 `ferroHeight` evaluations a frame** (231,401 vertices × 4) that were computed and discarded. Safe because `vNormal` has exactly one reader in r170 — `normal_fragment_begin`'s `vec3 normal = normalize( vNormal );` — and the page's fragment hook replaces `normal` on the next line; the `USE_TANGENT` and normal-map readers do not apply here. The stock chunk now supplies the geometry's own normals, which are +Y to 6.1e-17 after the `rotateX`. Covered by `checks/normal-check.mjs`, with `--control`, which pins the r170 reader set so an upgrade that adds one fails the check.
- ~~Low (verified): `shadow.radius` does nothing with `PCFSoftShadowMap` in r170; the soft branch never reads `shadowRadius`.~~ **Fixed 2026-12-04.** Confirmed in the r170 shader: `getShadow`'s `SHADOWMAP_TYPE_PCF_SOFT` branch uses a bare `texelSize` and never reads `shadowRadius`, which appears only in the `SHADOWMAP_TYPE_PCF` branch. The dead line was deleted and a comment left in its place.
- ~~Low: `RGBELoader().load` has no onError, so a failed HDR shows no message and the blob URL is never revoked.~~ **Fixed 2026-12-04.** The fetch's own `.catch` cannot see a loader failure, so a bad decode was silent and the blob URL leaked. The handler revokes the URL and says the fluid will not mirror the room.
