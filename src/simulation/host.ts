import { SimEngine } from './engine';
import {
  buildFullState,
  buildRenderState,
  emptyRenderState,
} from './workerProtocol';
import type {
  FullState,
  RenderState,
  WorkerCommand,
  WorkerMessage,
} from './workerProtocol';
import type {
  MissionState,
  PowerState,
  SimBody,
  SimEvent,
  SimulationStats,
  ToolState,
  ToolType,
  Vec3,
} from '../types';
import { SCENE_SCALE } from './engine';

const FULL_INTERVAL_MS = 100;
const EVENT_CAP = 80;

export class SimulationHost {
  /** Dense per-frame render buffers (updated ~60 Hz, main renderer reads these). */
  readonly render: RenderState = emptyRenderState();

  /** Mirrored full state (updated ~10 Hz, HUD / raycast / selection read these). */
  bodies: SimBody[] = [];
  bodyIndex = new Map<string, SimBody>();
  tugs: RenderState['tugs'] = [];
  beams: RenderState['beams'] = [];
  explosions: RenderState['explosions'] = [];
  tools: ToolState[] = [];
  stats: SimulationStats = emptyStats();
  mission: MissionState = emptyMission();
  power: PowerState = emptyPower();
  events: SimEvent[] = [];

  /** Bumped every time the full-state mirror refreshes (used for color caching). */
  fullVersion = 0;

  /** Direct engine reference in sync fallback mode (also handy for tests). */
  readonly engine: SimEngine | null;

  private readonly useWorker: boolean;
  private worker: Worker | null = null;
  private listeners = new Set<(ev: SimEvent) => void>();
  private requestId = 0;
  private lastFull = 0;
  private eventSeq = 0;

  private _paused = false;
  private _speed = 1;

  constructor() {
    this.useWorker = typeof Worker !== 'undefined' && typeof window !== 'undefined';
    if (this.useWorker) {
      this.engine = null;
      this.initWorker();
    } else {
      this.engine = new SimEngine();
      this.syncDrain(true);
    }
  }

  // ------------------------------------------------------------- lifecycle

  private initWorker(): void {
    try {
      this.worker = new Worker(new URL('../simulation/worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (e: MessageEvent<WorkerMessage>) => this.handleMessage(e.data);
    } catch {
      this.worker = null;
      (this as { engine: SimEngine | null }).engine = new SimEngine();
    }
  }

  step(_realDt: number): void {
    if (this.engine) {
      this.engine.step(_realDt);
      this.syncDrain(false);
    }
  }

  reset(): void {
    this.bodies = [];
    this.bodyIndex.clear();
    this.tugs = [];
    this.beams = [];
    this.explosions = [];
    this.tools = [];
    this.events = [];
    this.stats = emptyStats();
    this.mission = emptyMission();
    this.power = emptyPower();
    this._paused = false;
    this._speed = 1;
    this.fullVersion++;
    if (this.engine) {
      this.engine.reset();
      this.syncDrain(true);
    } else {
      this.post({ type: 'RESET' });
    }
  }

  // -------------------------------------------------------- pause / speed

  get paused(): boolean {
    return this.engine ? this.engine.paused : this._paused;
  }

  set paused(p: boolean) {
    this._paused = p;
    if (this.engine) this.engine.setPaused(p);
    else this.post({ type: 'SET_PAUSED', paused: p });
  }

  get speed(): number {
    return this.engine ? this.engine.speed : this._speed;
  }

  set speed(s: number) {
    this._speed = s;
    if (this.engine) this.engine.speed = s;
    else this.post({ type: 'SET_SPEED', speed: s });
  }

  // ------------------------------------------------------------- commands

  deployTug(targetId: string): { ok: boolean; reason?: string } {
    return this.deployTool('ION_TUG', targetId);
  }

  deployLaser(targetId: string): { ok: boolean; reason?: string } {
    return this.deployTool('LASER', targetId);
  }

  deploySail(targetId: string): { ok: boolean; reason?: string } {
    return this.deployTool('DRAG_SAIL', targetId);
  }

  deployTool(
    type: ToolType,
    targetId: string,
  ): { ok: boolean; reason?: string } {
    if (this.engine) {
      const res = this.engine.deployTool(type, targetId);
      this.syncDrain(true);
      return res;
    }
    // Worker mode: optimistic dispatch, result reconciled asynchronously.
    const tool = this.tools.find((t) => t.type === type);
    const target = this.bodyIndex.get(targetId);
    if (!target) return { ok: false, reason: 'Target no longer exists.' };
    if (!tool || tool.status !== 'AVAILABLE') {
      return { ok: false, reason: 'That tool is busy.' };
    }
    tool.status = 'COOLDOWN';
    tool.cooldownLeft = tool.cooldown;
    this.requestId++;
    this.post({ type: 'DEPLOY', tool: type, targetId, requestId: this.requestId });
    return { ok: true };
  }

  private post(cmd: WorkerCommand): void {
    if (this.worker) this.worker.postMessage(cmd);
  }

  // ------------------------------------------------------------- messages

  private handleMessage(msg: WorkerMessage): void {
    if (msg.type === 'RENDER') {
      this.applyRender(msg.state);
    } else if (msg.type === 'FULL') {
      this.applyFull(msg.state);
    } else if (msg.type === 'DEPLOY_RESULT') {
      if (!msg.ok) {
        this.dispatchEvent({
          id: this.eventSeq++,
          kind: 'NOTICE',
          message: msg.reason ?? 'Cannot deploy tool.',
          severity: 'warning',
          time: this.mission.elapsed,
        });
      }
    }
  }

  private applyRender(state: RenderState): void {
    const r = this.render;
    r.count = state.count;
    r.positions.set(state.positions);
    r.flags.set(state.flags);
    r.radii.set(state.radii);
    r.sailGrow.set(state.sailGrow);
    this.tugs = state.tugs;
    this.beams = state.beams;
    this.explosions = state.explosions;
    r.sweeps = state.sweeps;
  }

  private applyFull(full: FullState): void {
    this.bodies = full.bodies;
    this.bodyIndex.clear();
    for (const b of full.bodies) this.bodyIndex.set(b.id, b);
    this.stats = full.stats;
    this.mission = full.mission;
    this.tools = full.tools;
    this.power = full.power;
    for (const ev of full.events) this.dispatchEvent(ev);
    this.fullVersion++;
  }

  /** Sync-fallback: mirror the engine into render/full lanes. */
  private syncDrain(forceFull: boolean): void {
    const eng = this.engine;
    if (!eng) return;
    this.applyRender(buildRenderState(eng));

    const now = performance.now();
    if (!forceFull && now - this.lastFull < FULL_INTERVAL_MS) return;
    this.lastFull = now;
    this.applyFull(buildFullState(eng, eng.events.length));
  }

  // ------------------------------------------------------------- events

  onEvent(fn: (ev: SimEvent) => void): () => void {
    this.listeners.add(fn);
    if (this.engine) {
      // Live events in sync mode are dispatched by the engine itself; forward them.
      this.engine.onEvent((ev) => this.dispatchEvent(ev));
    }
    return () => this.listeners.delete(fn);
  }

  private dispatchEvent(ev: SimEvent): void {
    this.events.push(ev);
    if (this.events.length > EVENT_CAP) this.events.shift();
    this.listeners.forEach((fn) => fn(ev));
  }

  // ------------------------------------------------------------- raycasting

  raycast(
    origin: Vec3,
    direction: Vec3,
  ): { id: string; dist: number } | null {
    let best: { id: string; dist: number } | null = null;
    for (const b of this.bodies) {
      if (b.removed) continue;
      const cx = b.pos.x * SCENE_SCALE - origin.x;
      const cy = b.pos.y * SCENE_SCALE - origin.y;
      const cz = b.pos.z * SCENE_SCALE - origin.z;
      const radius = b.type === 'DEBRIS' ? 0.06 : 0.1;
      const radius2 = radius * radius;
      const bVal = cx * direction.x + cy * direction.y + cz * direction.z;
      if (bVal < 0) continue;
      const c2 = cx * cx + cy * cy + cz * cz;
      const d2 = c2 - bVal * bVal;
      if (d2 > radius2) continue;
      const t = bVal - Math.sqrt(radius2 - d2);
      if (best === null || t < best.dist) best = { id: b.id, dist: t };
    }
    return best;
  }
}

function emptyStats(): SimulationStats {
  return {
    objectsInOrbit: 0,
    debrisCount: 0,
    activeSatellites: 0,
    inactiveSatellites: 0,
    collisions: 0,
    removals: 0,
    score: 0,
    energyUsed: 0,
    laserShots: 0,
    elapsed: 0,
    deadline: 0,
    kessler: false,
    battery: 800,
    batteryMax: 1000,
    chargeRate: 0,
    tugFuel: 120,
    tugFuelMax: 120,
    stormActive: false,
    stormTimeLeft: 0,
    storms: 0,
  };
}

function emptyMission(): MissionState {
  return {
    status: 'ACTIVE',
    initialDebris: 0,
    debrisWin: 0,
    debrisFail: 0,
    deadline: 0,
    elapsed: 0,
  };
}

function emptyPower(): PowerState {
  return {
    battery: 800,
    batteryMax: 1000,
    chargeRate: 0,
    panelAngle: 0,
    panelNormal: { x: 1, y: 0, z: 0 },
    sunAngle: 0,
    sunDir: { x: 1, y: 0, z: 0 },
  };
}

/** Process-wide host singleton used by the app. */
export const simEngine = new SimulationHost();
