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

**Power** — every tool runs on a shared battery charged by sun-facing solar panels (charging waxes and wanes as the panels rotate). Every cleaning action costs battery, so managing the charge while tools cooldown is the core rhythm. `M` mutes the procedural sound effects.

**Space weather** — solar storms randomly expand the upper atmosphere: LEO drag multiplies (great for deorbiting) while your panels harvest less light.

**Tools** — research progression: score from cleaning unlocks the fleet, then keeps upgrading it. Fragment Collector (free) → Robotic Arm (30) → Magnetic Sweep (60) → Capture Net (120) → Harpoon Tether (200) → Cleanup Drone (300). Every tool levels up automatically at score milestones (max level 3): bigger areas, lower battery cost, shorter cooldowns. Unlocks stay unlocked for the mission.
- **Fragment Collector** (`1`) — removes a single small debris fragment instantly. 5 battery, 3s cooldown (2.5s / 2s), +10 score per capture.
- **Robotic Arm** (`2`) — precision capture from the cleanup station: grabs any single object — fragment, satellite, or derelict — and removes it instantly. 40 battery (Lv 2: 30, Lv 3: 20), 8s cooldown (6s / 4s), +10 score per capture.
- **Magnetic Sweep** (`3`) — EM pulse anchored to any object that instantly removes every debris fragment within 900 km (1100 / 1300 at higher levels). 45 battery (35 / 30), 30s cooldown (25 / 20).
- **Capture Net** (`4`) — area capture zone that snares up to 12 fragments at once within 700 km (800 / 900 at higher levels). 50 battery (40 / 30), 15s cooldown (12 / 9), +10 per fragment.
- **Harpoon Tether** (`5`) — spears a single large satellite or derelict and removes it instantly (not for small fragments). 60 battery, 25s cooldown (20 / 15), +10 score.
- **Cleanup Drone** (`6`) — drone swarm that instantly removes everything within 2000 km (2500 / 3000 at higher levels). The ultimate cleaning tool. 90 battery (75 / 60), 60s cooldown (45 / 30).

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
