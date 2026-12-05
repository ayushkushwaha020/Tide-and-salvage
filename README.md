# Tide & Salvage

**Play Live:** https://tide-and-salvage.onrender.com/

A 3D ocean-skimming and coral reef restoration browser game built with **Three.js**, **React**, **TypeScript**, and **Tailwind CSS**.

## Features
- **Switchable Deck Captains (`C` or Shop):** Swap live between `Coastal Skipper`, `Abyssal Diver`, `Marine Ranger`, and `Storm Buccaneer` piloting on your deck with custom uniforms and headgear.
- **Rare Salvage, Hazards & Fever Combos:** Hunt **Golden Ambergris Buoys** (`3.2x` value) and **Bio-Coral Recovery Pods** (`+15 XP / -6s CD`), disperse **Oil Slicks**, graze **Whirlpool** rims for speed boosts, complete timed **Maritime Contracts**, and stack **Ocean Fever (`x1`–`x3`)**.
- **Harbor Lighthouse & Dock Upgrades:** Construct the striped **Harbor Lighthouse**, **Offshore Solar Floats**, and **Hydraulic Compactor Crane** at the Recycling Dock.
- **5 Customizable Salvage Vessels:** Start in a **Minecraft-style Oak Rowboat** (`Timber Skiff`) with animated oars, and upgrade to the `Twin-Hull Skimmer`, `Hydro-Vac Trawler`, `Magnetic Reef Sweeper`, and `Ocean Guardian Cruiser`.
- **15 Concentric Ocean Zones:** Skim floating plastic, oil drums, and crates with spatial-bucket `O(1)` lookup and automatic straggler cleanup on zone completion.
- **Living Reef Ecosystem:** Watch water clarity shift from murky teal to crystal turquoise as zones clear, blooming coral reefs and swimming reef fish schools.
- **Autonomous Skimmer Drone & Upgrades:** Deploy a hydrofoil cargo drone to shuttle salvaged debris to the Recycling Dock, unlock 12-skill progression across 4 branches, and recover 8 sunken relics.
- **Cross-Platform Controls:** Full desktop pointer-lock + drag-orbit fallback, plus responsive mobile virtual helm stick, boost, and overdrive controls.

## Controls
- **Move:** `WASD` / `Arrow Keys` (Desktop) or **Virtual Helm Stick** (Mobile)
- **Boost:** `Shift` (Desktop) or **Boost** button (Mobile)
- **Camera:** `Mouse` (drag or pointer lock) / `Swipe` (Mobile)
- **Switch POV:** `1` (1st-person) / `2` (2nd-person) / `3` (3rd-person) / `V` (cycle)
- **Switch Captain:** `C` (or Shop selector)
- **Recycle at Dock:** `F` (or tap prompt)
- **Overdrive:** `Q` (when unlocked)
- **Shop:** `B`
- **Skills & Sonar Log:** `J`
- **Mute / Sound:** `M`
- **Pause / Menu:** `Esc`

## Local Development
```bash
npm ci
npx tsc -b
npm test
npm run dev -- --port 5173
```

## Tech Stack
- React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- Three.js (`InstancedMesh`, custom GLSL ocean caustics/Fresnel/sun-glint shader, GPU vertex-shader bobbing & fish tail-wag)
- Vitest for engine unit tests
