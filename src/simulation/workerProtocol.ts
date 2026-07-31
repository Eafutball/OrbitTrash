import type {
  MissionState,
  PowerState,
  SimBody,
  SimEvent,
  SimulationStats,
  ToolState,
  ToolType,
  TugEntity,
  Vec3,
} from '../types';
import type { SimEngine } from './engine';
import { MAX_BODIES } from './engine';

// Render-lane flags (one byte per body slot)
export const FLAG_ALIVE = 1;
export const FLAG_TYPE_SHIFT = 1;
export const FLAG_TYPE_MASK = 3; // 0 debris, 1 satellite, 2 inactive
export const FLAG_SAIL = 1 << 3;
export const FLAG_STATION = 1 << 4;
export const FLAG_TOWED = 1 << 5;

export interface RenderTug {
  id: string;
  pos: Vec3;
  vel: Vec3;
  state: TugEntity['state'];
  fuel: number;
}

export interface RenderBeam {
  start: Vec3;
  end: Vec3;
  t: number;
  dur: number;
}

export interface RenderBoom {
  pos: Vec3;
  t: number;
  dur: number;
  size: number;
}

export interface RenderSweep {
  pos: Vec3;
  radius: number;
  t: number;
  dur: number;
}

/** Per-frame, copy-on-write render state (dense typed arrays, no GC in hot path). */
export interface RenderState {
  positions: Float32Array;
  flags: Uint8Array;
  radii: Float32Array;
  sailGrow: Float32Array;
  count: number;
  tugs: RenderTug[];
  beams: RenderBeam[];
  explosions: RenderBoom[];
  sweeps: RenderSweep[];
}

export function emptyRenderState(): RenderState {
  return {
    positions: new Float32Array(MAX_BODIES * 3),
    flags: new Uint8Array(MAX_BODIES),
    radii: new Float32Array(MAX_BODIES),
    sailGrow: new Float32Array(MAX_BODIES),
    count: 0,
    tugs: [],
    beams: [],
    explosions: [],
    sweeps: [],
  };
}

export function buildRenderState(e: SimEngine): RenderState {
  const positions = new Float32Array(MAX_BODIES * 3);
  const flags = new Uint8Array(MAX_BODIES);
  const radii = new Float32Array(MAX_BODIES);
  const sailGrow = new Float32Array(MAX_BODIES);

  const bodies = e.bodies;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.removed) continue;
    positions[i * 3] = b.pos.x;
    positions[i * 3 + 1] = b.pos.y;
    positions[i * 3 + 2] = b.pos.z;
    radii[i] = b.radius;
    let f = FLAG_ALIVE;
    f |= (b.type === 'DEBRIS' ? 0 : b.type === 'SATELLITE' ? 1 : 2) << FLAG_TYPE_SHIFT;
    if (b.sail) f |= FLAG_SAIL;
    if (b.id === 'laser-station') f |= FLAG_STATION;
    if (b.tug) f |= FLAG_TOWED;
    flags[i] = f;
    sailGrow[i] = Math.min(1, b.sailAge / 30);
  }

  const tugs: RenderTug[] = [];
  for (const tug of e.tugs) {
    if (tug.state === 'IDLE') continue;
    tugs.push({
      id: tug.id,
      pos: { ...tug.pos },
      vel: { ...tug.vel },
      state: tug.state,
      fuel: tug.fuel,
    });
  }

  const station = e.bodyIndex.get('laser-station');
  const beams: RenderBeam[] = [];
  for (const beam of e.beams) {
    const target = e.bodyIndex.get(beam.targetId);
    if (!station || station.removed || !target || target.removed) continue;
    beams.push({
      start: { ...station.pos },
      end: { ...target.pos },
      t: beam.t,
      dur: beam.dur,
    });
  }

  const explosions: RenderBoom[] = [];
  for (const ex of e.explosions) {
    explosions.push({ pos: { ...ex.pos }, t: ex.t, dur: ex.dur, size: ex.size });
  }

  const sweeps: RenderSweep[] = [];
  for (const sw of e.sweeps) {
    sweeps.push({
      pos: { ...sw.pos },
      radius: sw.radius,
      t: sw.timer,
      dur: sw.dur,
    });
  }

  return {
    positions,
    flags,
    radii,
    sailGrow,
    count: bodies.length,
    tugs,
    beams,
    explosions,
    sweeps,
  };
}

export interface FullState {
  bodies: SimBody[];
  stats: SimulationStats;
  mission: MissionState;
  tools: ToolState[];
  power: PowerState;
  events: SimEvent[];
  sentEvents: number;
}

export function buildFullState(e: SimEngine, sentEvents: number): FullState {
  const bodies: SimBody[] = [];
  const engineBodies = e.bodies;
  for (let i = 0; i < engineBodies.length; i++) {
    const b = engineBodies[i];
    if (b.removed) continue;
    bodies.push({ ...b, renderSlot: i });
  }
  const events = e.events.slice(sentEvents);
  return {
    bodies,
    stats: { ...e.stats },
    mission: { ...e.mission },
    tools: e.tools.map((t) => ({ ...t })),
    power: {
      ...e.power,
      panelNormal: { ...e.power.panelNormal },
      sunDir: { ...e.power.sunDir },
    },
    events,
    sentEvents: e.events.length,
  };
}

export type WorkerCommand =
  | { type: 'SET_PAUSED'; paused: boolean }
  | { type: 'SET_SPEED'; speed: number }
  | { type: 'RESET' }
  | { type: 'DEPLOY'; tool: ToolType; targetId: string; requestId: number };

export type WorkerMessage =
  | { type: 'RENDER'; state: RenderState }
  | { type: 'FULL'; state: FullState }
  | { type: 'DEPLOY_RESULT'; requestId: number; ok: boolean; reason?: string };
