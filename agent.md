# Repository Agent Ledger — Tide & Salvage

> Single-file orientation ledger for any AI agent or developer working on this repository.

## 1. Repository & Contact Metadata
- **Project Name:** Tide & Salvage — 3D Ocean Skimmer & Reef Cleaner Game
- **GitHub Repository:** *(Not yet created — suggested: `https://github.com/ayushkushwaha020/tide-and-salvage`)*
- **Owner / Maintainer Contact:** `Ayush Kushwaha <ayushkush880@gmail.com>`
- **Local Workspace Path:** `F:\anti gravity\tide-and-salvage`
- **Initial Creation Date:** `2026-12-03`

---

## 2. Commit History & Count
- **Total Commits:** `2`
- **Recorded History:**
  1. `6338d60` | `2026-12-03` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `feat: initialize Tide & Salvage 3D ocean skimmer game` (`31` files, `8,039` insertions)
  2. `HEAD` (`feat: polish Tide & Salvage with caustics, coral bloom, combo, dock LED board, radar, and Vitest suite`) | `2026-12-03` | `Ayush Kushwaha <ayushkush880@gmail.com>` | Added procedural ocean caustic/dock textures & `DockDisplayBoard`, blooming coral reef clusters, 5 distinct vessel silhouettes + stern props, vacuum suction pull, rising-pitch skim combo (`2x+`), dock distance indicator & mini-radar HUD, and Vitest unit tests

---

## 3. Commands Used
```bash
npm ci
npx tsc -b
npm test
npm run dev -- --port 5173
npm run build
```

---

## 4. Render Deployment Configuration
- **Blueprint:** `render.yaml` (`static` site, `npm ci && npm run build`, publish `dist`, SPA fallback + security headers)

---

## 5. Architecture & File Map
- `src/engine/OceanScene.ts` (`OceanScene`) — Three.js loop, 3-zone instanced debris window (`[prev, current, next]`), boat steering, auto-skimming, water-clarity color transition, texel-snapped shadows, `webglcontextlost` recovery, and validated `localStorage` persistence (`tide_and_salvage_v1`).
- `src/engine/oceanField.ts` (`OceanDebrisField`) — 15 concentric ocean zones with 2D spatial bucket grid (`O(1)` skim & relic checks).
- `src/engine/boatAndProps.ts` (`SalvageBoatRig`, `buildOceanEnvironment`) — 5 vessel tiers, floating dock, instanced atoll islands, clouds, and animated reef fish schools.
- `src/engine/SkimmerDrone.ts` (`SkimmerDrone`) — Autonomous hydrofoil cargo drone with persisted shuttle state.
- `src/audio/soundEngine.ts` (`soundEngine`) — Zero-dependency Web Audio synthesizer.
- `src/components/` — `ErrorBoundary.tsx`, `HUD.tsx`, `MobileControls.tsx`, `ShopModal.tsx`, `JournalModal.tsx`, `ToastFeed.tsx`.
