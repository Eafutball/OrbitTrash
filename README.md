# OrbitTrash

Interactive 3D orbital debris simulator. Model a near-Earth debris field, watch collisions spiral into a Kessler syndrome, and fight back with six cleanup tools unlocked by score.

## Run

```bash
npm install
npm run dev       # dev server at http://localhost:5173
npm run build     # production build → dist/
npm test          # physics + FSM + store unit tests (Vitest)
npm run typecheck
```

## Gameplay

The simulation is a 5-minute (simulated) mission. Reduce debris to 50% of the initial count to win before time expires; let it double (or trigger a Kessler cascade) and you lose.

**Power & fuel** — every tool runs on a shared battery charged by sun-facing solar panels (charging waxes and wanes as the panels rotate). The ion tug also burns propellant; towing heavy objects spends it fast. `M` mutes the procedural sound effects.

**Space weather** — solar storms randomly expand the upper atmosphere: LEO drag multiplies (great for deorbiting) while your panels harvest less light.

**Tools** — research progression: score from cleaning unlocks the fleet. Tug (free) → Laser (30 pts) → Drag Sail (60) → Magnetic Sweep (120) → Net (200) → Kinetic Rod (300).
- **Ion Tug** (`1`) — docks with a target and tows it into a decaying orbit. Fuel-limited and mass-sensitive: light fragments fall fast, heavy derelicts drain propellant.
- **Laser** (`2`) — vaporizes small debris fragments instantly and ablates larger satellites/derelicts toward reentry. 40 battery per shot, 10s cooldown, +10 score per hit. The laser array platform is indestructible and never breaks.
- **Drag Sail** (`3`) — deploy a sail on LEO debris (< 2000 km); drag multiplies and the piece decays quickly. 30 battery, single-use.
- **Magnetic Sweep** (`4`) — anchor a pulsing EM field on any satellite: everything within 900 km is marked, dragged down, and deorbits for a steady score trickle. 1.8 battery/s while active, 90s duration, 75s cooldown.
- **Net** (`5`) — deploy a 700 km capture zone that bags up to 12 fragments at once. 60 battery, 40s cooldown.
- **Kinetic Rod** (`6`) — fire a hypervelocity rod at a satellite or derelict: it shatters into fast-decaying fragments with a shock that nudges neighbors. 50 battery, 25s cooldown.

**Controls**: `Space` pause · `1`–`6` tools (locked tools show their score requirement) · `Esc` deselect · `H` help · `M` mute · `R` reset · drag to orbit camera, scroll to zoom, click to select/deploy · on touch devices a virtual joystick drives the camera.

## Architecture

```
src/
  types/            SimBody, tools, mission, stats, power/weather types
  utils/            math helpers, procedural textures & audio (no external assets)
  simulation/       engine (pure TS physics core, unit-tested)
                    fsm (mission state machine), worker + workerProtocol + host
  store/            Zustand store wrapping the host facade
  hooks/            useSimSnapshot — poll-and-render hook
  components/three/ R3F scene: shader Earth, orbit rings, instanced bodies, effects
  components/HUD/   TopBar, ToolPalette, TimeControls, InfoSidebar, Notifications, MissionPanel
```

In the browser the physics engine runs inside a **Web Worker** (`simulation/worker.ts`). A dense render lane (`Float32Array` positions/flags, no per-frame allocation) streams to the main thread ~60 Hz, and a full state mirror refreshes ~10 Hz for the HUD, raycasting, and selection. `simulation/host.ts` is the main-thread facade (with a sync fallback used by tests). The standalone `SimEngine` remains the unit-tested core.

Physics is intentionally game-tuned (exaggerated collision radii, min relative-speed threshold, weighted spatial hash) rather than real-world scale, so Kessler is observable and winnable in a 5-minute session.

## Notes

- `src/simulation/smoke.ts` runs a headless engine harness until the mission resolves: `npx tsx src/simulation/smoke.ts`.
- `scripts/smoke-browser.mjs` drives a real headless Chrome (Playwright-core) against the production build to check the HUD, deploy flow, and console errors: `node scripts/smoke-browser.mjs`.
- `screenshots/` holds captures from the browser smoke test.
- Node 20+ required.
