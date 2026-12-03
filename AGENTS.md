# AGENTS.md — Tide & Salvage

## Workspace Rules
- Keep all source files, `node_modules`, and temporary artifacts on `F:\anti gravity\tide-and-salvage`.
- Run `npx tsc -b` after TypeScript edits before committing.
- Update `agent.md` when adding commits or changing architecture/deployment config.
- Follow defensive WebGL and mobile UX patterns (`ErrorBoundary`, `webglcontextlost` recovery, `(pointer: coarse)` touch detection, `env(safe-area-inset-*)`, full `.dispose()` cleanup).
