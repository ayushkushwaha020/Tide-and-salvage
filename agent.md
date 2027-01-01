# Repository Agent Ledger — Tide & Salvage

> Single-file orientation ledger for any AI agent or developer working on this repository.

## 1. Repository & Contact Metadata
- **Project Name:** Tide & Salvage — 3D Ocean Skimmer & Reef Cleaner Game
- **GitHub Repository:** `https://github.com/ayushkushwaha020/Tide-and-salvage`
- **Remote (`origin`):** `https://github.com/ayushkushwaha020/Tide-and-salvage.git`
- **Active Branch:** `main`
- **Owner / Maintainer Contact:** `Ayush Kushwaha <ayushkush880@gmail.com>`
- **Local Workspace Path:** `F:\anti gravity\tide-and-salvage`
- **Initial Creation Date:** `2026-12-03`

---

## 2. Commit History & Count
- **Total Commits:** `20`
- **Recorded History:**
  1. `6338d60` | `2026-12-03` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `feat: initialize Tide & Salvage 3D ocean skimmer game` (`31` files, `8,039` insertions)
  2. `57f45dc` | `2026-12-03` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `feat: polish Tide & Salvage with caustics, coral bloom, combo, dock LED board, radar, and Vitest suite` (`11` files, `670` insertions)
  3. `4e0b9ff` | `2026-12-03` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `docs: record GitHub origin remote in agent.md`
  4. `fc87abb` | `2026-12-03` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `fix: move build/type deps to dependencies and exclude tests from tsc app build for Render`
  5. `29cef71` | `2026-12-03` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `fix: add npm start script for Render Web Service`
  6. `37e76f1` | `2026-12-04` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `fix: fix orphaned debris clearing, upgrade ocean/island graphics, and add 1/2/3 POV + labeled HUD buttons`
  7. `af81d85` | `2026-12-04` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `fix: address Council of Critiques audit across controls, gameplay, WebGL perf, UI, and deploy`
  8. `f25355b` | `2026-12-04` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `feat: add Minecraft oak boat, sculpted hub fish, ocean shader, and [B]/[J]/[M] HUD labels`
  9. `3dfbd59` | `2026-12-04` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `fix: refine fish silhouette with streamlined body and pectoral/tail fins`
  10. `ff670f2` | `2026-12-04` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `fix: auto-clear all debris in completed zones on load and zone unlock`
  11. `4968b22` | `2026-12-04` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `fix: resolve full Council of Critiques audit across WebGL, gameplay, UI/a11y, and tests`
  12. `d108099` | `2026-12-04` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `docs: add README.md with live Render game link`
  13. `e6dbf01` | `2026-12-05` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `feat: add 4 switchable captains, harbor lighthouse & dock upgrades, rare salvage, whirlpool/oil hazards, contracts & fever`
  14. `e6dbf01..HEAD~2` | `2026-12-05` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `style: add cool sky bounce light and 2048px desktop shadows`
  15. `1ffe941` | `2026-12-07` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `feat: add pixel skin shading, contact AO, sky cycle, ambient chimes & RIFT telemetry`
  16. `cb07039` | `2026-12-07` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `feat: fix cleared-zone debris, spatial murky water transition, dense coral & unlimited drones`
  17. `4208d34` | `2026-12-08` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `fix: surface coral reefs, clean HUD layout, soften ocean glare, fix Fever & modal resume` | Raised Zone-1 coral clusters above water surface with vibrant density, softened ocean glare & added volumetric shader clouds, rotated initial boat spawn heading into open debris, added instant `[Q]` Hydro Surge fallback, applied Fever multiplier before payout, rebalanced starter Orders, docked Orders safely below top HUD, and resumed sailing cleanly when closing modals.
  18. `aae02f2` | `2026-12-13` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `feat: redesign vessel salvage gear, drones & propellers with Roblox PBR materials & SVG icons` | Added `src/engine/vesselGearModels.ts` with Roblox `SurfaceAppearance`-style diamond-plate non-skid, brushed marine steel/bronze, and oiled teak PBR textures; upgraded `boatAndProps.ts` and `SkimmerDrone.ts` with multi-vane bow skimmer paddlewheels, 3-blade bronze stern propellers, brass ship helm wheels, captain salvage gaff hooks, and ocean-sky `PMREMGenerator` IBL in `OceanScene.ts`; added `src/components/VesselIcon.tsx` to `ShopModal.tsx` & `HUD.tsx`.
  19. `353dbc5` | `2027-01-01` | `Ayush Kushwaha <ayushkush880@gmail.com>` | `feat: upgrade articulated Captain rig, flowing coat-tails, wake plume shader & hydro-drone` | Upgraded `SalvageBoatRig` captain (`boatAndProps.ts`) and `SkimmerDrone.ts`.
  20. `HEAD` (`feat: apply authentic Roblox Studio R15/studs/plastic shader graphics via REA extraction`) | `2027-01-01` | `Ayush Kushwaha <ayushkush880@gmail.com>` | Added `src/engine/robloxGraphics.ts` calibrated via REA extraction of Roblox Studio (`DefaultUnifiedPlasticFS`, `SmoothWaterFSUnified`, `studs.dds`, `morpherEditorR15.rbxmx`, `face.png`), upgrading `SalvageBoatRig` captain (`boatAndProps.ts`) to beveled R15 limbs & `MeshType=0` head with classic face decal, studded `SkimmerDrone.ts` (with headless Node `DataTexture` fallback for Vitest), and `SmoothWater`-calibrated ocean Fresnel reflection in `OceanScene.ts`.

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
- **Blueprint:** `render.yaml` (`static` site, `npm ci && npm run build`, publish `dist`, SPA fallback + CSP/Permissions-Policy/Cache-Control headers)

---

## 5. Architecture & File Map
- `src/engine/OceanScene.ts` (`OceanScene`) — Three.js loop, 3-zone instanced debris window (`[prev, current, next]`), boat steering, auto-skimming, water-clarity color transition, texel-snapped shadows, `webglcontextlost` recovery, and validated `localStorage` persistence (`tide_and_salvage_v1`).
- `src/engine/oceanField.ts` (`OceanDebrisField`) — 15 concentric ocean zones with 2D spatial bucket grid (`O(1)` skim & relic checks).
- `src/engine/boatAndProps.ts` (`SalvageBoatRig`, `buildOceanEnvironment`) — 5 vessel tiers, floating dock, instanced atoll islands, clouds, and animated reef fish schools.
- `src/engine/seaHazard.ts` (`SeaHazardManager`) — Swirl Whirlpool vortex hazard (eye stun/spill vs rim boost) and dispersible Oil Slick barrels.
- `src/engine/SkimmerDrone.ts` (`SkimmerDrone`) — Autonomous hydrofoil cargo drone with persisted shuttle state.
- `src/audio/soundEngine.ts` (`soundEngine`) — Zero-dependency Web Audio synthesizer.
- `src/components/` — `ErrorBoundary.tsx`, `HUD.tsx`, `MobileControls.tsx`, `ShopModal.tsx`, `JournalModal.tsx`, `ToastFeed.tsx`.
- `tsconfig.test.json` — TypeScript project reference covering `src/**/__tests__`.
