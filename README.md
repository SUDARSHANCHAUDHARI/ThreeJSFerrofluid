# ThreeJSFerrofluid

**Live demo:** https://ferrofluid-three.sudarshantechlabs.com

![License: MIT](https://img.shields.io/badge/license-MIT-green) ![three.js r170](https://img.shields.io/badge/three.js-r170-black) ![WebGL](https://img.shields.io/badge/platform-WebGL-blue)

> A steel dish of glossy black ferrofluid on a wooden table that rises into sharp spikes under a magnet you move, rendered live with three.js.

ThreeJSFerrofluid is a single-page WebGL piece. A chrome magnet follows the pointer over a dish of black liquid metal. Once the field passes a critical strength, the liquid rises into a hexagonal grid of spikes, and pressing lowers the magnet so they grow taller. It is for anyone who wants to play with magnetic liquid in a browser.

## Screenshots

![ThreeJSFerrofluid screenshot 1](screenshots/screenshot-1.jpg)
![ThreeJSFerrofluid screenshot 2](screenshots/screenshot-2.jpg)
![ThreeJSFerrofluid screenshot 3](screenshots/screenshot-3.jpg)
![ThreeJSFerrofluid screenshot 4](screenshots/screenshot-4.jpg)
![ThreeJSFerrofluid screenshot 5](screenshots/screenshot-5.jpg)

## Overview

Real ferrofluid forms spikes because of the Rosensweig instability: above a critical magnetic field, a flat surface becomes unstable and settles into a hexagonal pattern of peaks. This page models the look rather than the full physics. The liquid is one dense disc whose height comes from a function: a soft mound under the magnet plus cone-shaped spikes on a hexagonal grid that switch on above a threshold. There is no model file, no npm install and no build step.

## Features

- Lit by a real photographed workshop: the Poly Haven Studio HDR photo lights the scene, its windows and ceiling lamps are what the black, glossy liquid reflects, and it stands softly blurred behind the table.
- Spikes on a hexagonal grid that appear only above a critical field, with a slight per-spike wobble.
- A chrome magnet that follows the mouse, circles slowly over the centre when left alone, and drops lower while you hold the button.
- Touch: touch and drag. Keyboard: arrow keys move the magnet, Space lowers it.
- A steel dish on a pine-plank table, with soft shadows cast from the brightest ceiling lamp in the photo.
- A hamburger button opens the settings: **Magnet** show/hide, and sliders for **Strength**, **Spike height**, **Spacing** and **Roughness**.
- Reduced-motion support: with `prefers-reduced-motion`, the wobble and the idle circling stop.
- A plain message instead of a blank screen when WebGL is not available.

## Usage

Open the page through any static file server, not from the file system: it fetches its HDR light and the table textures from the `textures/` folder:

```sh
git clone https://github.com/SUDARSHANCHAUDHARI/ThreeJSFerrofluid.git
cd ThreeJSFerrofluid
python3 -m http.server 8080
# open http://localhost:8080
```

Requirements: a current browser with WebGL 2 and an internet connection. three.js and the fonts load from a CDN.

## How It Works

- **One height function.** `ferroHeight` gives the liquid's height at any point: `0.32 × field` for the mound, plus a spike whose profile is `(1 - d/R)²` around the nearest grid point, so the sides curve in and the tip is sharp. The field is a Gaussian around the magnet, scaled by how low the magnet hangs.
- **Hexagonal grid.** `hexOffset` finds the nearest point of a hexagonal grid by checking two offset rectangular grids and keeping the closer one.
- **Critical field.** Each spike's height is multiplied by `smoothstep(0.25, 0.75, field)` at its grid point, so nothing rises until the field passes the threshold.
- **Shape and shading.** The same function is injected into `MeshPhysicalMaterial` with `onBeforeCompile`: the vertex shader moves each vertex of a dense `RingGeometry` disc, and the fragment shader recomputes the normal per pixel by finite differences, so the spike tips stay sharp between vertices.
- **Light.** `textures/poly_haven_studio_1k.hdr.b64.txt` is a 1k Radiance HDR stored as base64 text. The page fetches it, turns it back into bytes, and hands it to `RGBELoader` through a blob URL; the result is both `scene.environment` and the background (`backgroundBlurriness` 0.3). The shadow-casting `DirectionalLight` points from the centre of the photo's brightest 0.05% of pixels, a ceiling lamp 47° up.
- **Known limit.** With Strength and Spike height both near their maximum, the spike tips can reach into the magnet.

## Tech Stack

- [three.js](https://threejs.org/) r170, loaded as ES modules from jsDelivr through an import map
- `MeshPhysicalMaterial` with `onBeforeCompile`, `RGBELoader` for the HDR light, `LatheGeometry`, soft shadow maps
- WebGL 2 and GLSL
- HTML and CSS, no framework and no build step
- Fonts: Saira Semi Condensed and Space Mono from Google Fonts
- Light and background: the [Poly Haven Studio](https://polyhaven.com/a/poly_haven_studio) HDRI from [Poly Haven](https://polyhaven.com/) (CC0), 1k
- Table textures: `hardwood2` colour, bump and roughness maps from the [three.js examples](https://github.com/mrdoob/three.js/tree/r170/examples/textures) (MIT)

## Deployment

Served by the shared **threejs-sites** Cloudflare Worker at
**https://ferrofluid-three.sudarshantechlabs.com**. A push to `main` does not deploy: after a change, redeploy from the `stl-edge` repo.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Framework preset | None |
| Build command | (empty, there is no build) |
| Build output directory | `/` |

`_headers` adds the security headers. There is no `_redirects`: it is one page with no routes.

**Visit counter.** `functions/api/visits.js` is a Cloudflare Pages Function at `/api/visits` (GET reads, POST adds one). The page counts one visit per browser per day and shows the total in the top-right corner. The count is stored in the shared D1 database `sudarshantechlabs-visits`, bound to the Pages project as `DB`, in the row `ferrofluid`; the table creates itself. Without the binding, or on a local server, the counter simply stays hidden.

## License

MIT © 2026 Sudarshan Kishor Chaudhari (SudarshanTechLabs) — see [LICENSE](LICENSE). The table textures in `textures/` come from the three.js repository and keep its MIT license. The HDR photo in `textures/` comes from Poly Haven and is CC0 (public domain).

---

## About

I'm Sudarshan Kishor Chaudhari, a Senior Quality Engineer, Test Automation specialist, and AI systems builder based in Bangkok, Thailand.

I have 13+ years of experience in software quality engineering, working across SaaS, fintech, gaming, web, mobile, cloud, and digital signage platforms. My background combines hands-on test automation with QA leadership, test strategy, CI/CD, release quality, production investigation, and cross-platform validation.

Alongside my professional QA career, I run [SudarshanTechLabs](https://sudarshantechlabs.com/), my independent engineering and product lab where I design, build, test, and ship software across Android, web, AI, cybersecurity, developer tooling, and cross-platform applications.

### What I work on

- ⚙️ **Quality Engineering & Test Automation** — Playwright, Selenium, Cypress, Appium, API testing, automation frameworks, end-to-end testing, CI/CD, release gates, GitHub Actions, risk-based testing, and production validation
- 🤖 **AI Systems & Automation** — AI agents, multi-agent orchestration, MCP servers, AI-assisted QA, prompt tooling, developer workflows, automation systems, and Claude Code plugins
- 📱 **Mobile & Cross-Platform Applications** — Android applications built with Kotlin and Jetpack Compose, Google Play releases, automated build and publishing pipelines, and cross-platform development spanning iOS, web, Windows, and macOS
- 🌐 **Web Applications & Platforms** — Full-stack applications using Next.js, TypeScript, Firebase, Cloudflare, REST APIs, and modern web infrastructure
- 🛠️ **Developer Tooling & CLI Engineering** — Rust, Python, TypeScript, CLI utilities, multi-repository tooling, build automation, release tooling, and engineering productivity systems
- 🛡️ **Cybersecurity & Observability** — Threat detection, log analysis, security auditing, vulnerability assessment, monitoring, and security-focused developer tools
- 📺 **Digital Signage & Device Platforms** — Content validation, playback testing, device compatibility, production investigation, monitoring, and QA across diverse hardware and operating-system environments

My work sits at the intersection of quality engineering, automation, AI, and software development. I approach products with a QA mindset from the beginning: understanding failure modes, designing for testability, automating repetitive work, and building release confidence into the engineering process.

Through SudarshanTechLabs, I also build products and tools from idea to production, covering architecture, development, testing, CI/CD, release automation, monitoring, and ongoing maintenance.

🌐 [sudarshantechlabs.com](https://sudarshantechlabs.com/) · 💼 [LinkedIn](https://linkedin.com/in/sudarshan-chaudhari) · 🐙 [GitHub](https://github.com/SUDARSHANCHAUDHARI) · ✉️ [sunny.sudarshan@gmail.com](mailto:sunny.sudarshan@gmail.com)
