# AGENTS.md

## Project

Browser Asteroids game, vanilla HTML/CSS/JS, fixed **800×600** play area.

## Hard constraints

- **Zero dependencies.** No npm packages, frameworks, bundlers, CDNs, or external assets/fonts. Only browser APIs (`canvas`, `requestAnimationFrame`, Web Audio if needed).
- **No build step.** Files must run as-is from a static server. Never add `package.json`, lockfiles, or tooling without asking first.
- If you introduce ES modules (`<script type="module">`), it must be served over HTTP — `file://` blocks module imports. Plain `<script>` works from `file://`.
- Respect the 800×600 canvas size; scale the canvas via CSS rather than changing logical dimensions.

## Layout

- `index.html` — canvas 800×600 + `<script src="game.js">` (plain script, no modules).
- `game.js` — entire game in one IIFE: entities, physics, input, canvas rendering, Web Audio synth.
- `style.css` — page background and responsive canvas scaling.
- No `package.json`, tests, linter, or CI. Do not add them without explicit approval.

## Run / verify

- Open `index.html` directly, or `python -m http.server 8000` and browse to it.
- There is no Node.js in the environment (`node` is not installed); do not run `npm`/`npx`.
- Visual check: headless Chrome is available at `C:\Program Files\Google\Chrome\Application\chrome.exe` (`--headless=new --screenshot=...`).

## License

GPL-3.0. Derivative distributions must stay GPL-3.0; keep the license file intact.
