import type {
  BeamEntity,
  BodyType,
  ExplosionEntity,
  MissionState,
  PowerState,
  SimBody,
  SimEvent,
  SimulationStats,
  SweepEntity,
  ToolState,
  ToolType,
  TugEntity,
  Vec3,
  WeatherState,
} from '../types';
import {
  clamp,
  copyVec,
  dist,
  dot,
  length,
  normalize,
  rand,
  randInt,
  sub,
  v3,
} from '../utils/math';
import { MissionFSM } from './fsm';

export const MU = 398600.4418; // km^3 / s^2
export const EARTH_RADIUS = 6371; // km
export const REENTRY_ALT = 100; // km
export const ESCAPE_RADIUS = 60000; // km
export const DRAG_START = 500; // km
export const SIM_TIME_SCALE = 60; // sim seconds per real second
export const STEP = 4; // sim seconds per physics substep
export const MAX_BODIES = 4096;
export const SCENE_SCALE = 1 / EARTH_RADIUS;

const TUG_ACCEL = 0.18; // km/s^2
const TUG_DOCK_DIST = 1.5; // km — catch radius where docking completes
const TUG_CLOSE_MAX = 1.5; // km/s max closing speed on final approach
const TUG_APPROACH_K = 0.35; // 1/s — closing speed target per km of distance
const LASER_NUDGE = 0.004; // km/s per shot
const SAIL_DRAG_MULT = 60;
const MIN_COLLISION_REL_SPEED = 1.0; // km/s — co-moving shrapnel does not collide

// Magnetic sweep (area cleanup)
export const SWEEP_RADIUS = 900; // km
export const SWEEP_DUR = 90; // sim-seconds
const SWEEP_MAX_PULL = 0.004; // km/s per sim-second at the field center
export const SWEEP_POWER_DRAW = 1.8; // battery per sim-second
const SWEEP_MIN_START_BATTERY = 25;

// Net (area capture)
export const NET_RADIUS = 700; // km
const NET_MAX_CAPTURES = 12;
export const NET_COST = 60;

// Kinetic impactor (single-target shatter)
export const KINETIC_COST = 50;
const KINETIC_FRAGS = 3;
const KINETIC_FRAG_DRAG = 18; // drag multiplier for shatter fragments
const KINETIC_SHOCK_RADIUS = 300; // km — shockwave nudge radius
const KINETIC_SHOCK_NUDGE = 0.002; // km/s retrograde kick at point-blank

// Power & fuel
export const BATTERY_MAX = 1000; // battery units
export const BATTERY_START_FRACTION = 0.8;
export const SOLAR_BASE = 1.6; // units per sim-second at perfect sun alignment
export const PANEL_SPIN = (Math.PI * 2) / 240; // rad per sim-second (full turn / 4 real seconds)
export const SUN_SPIN = 0.002; // rad per sim-second
export const SOLAR_STORM_MULT = 0.6; // charging penalty while a storm is active
export const POWER_LOW_FRACTION = 0.1;
export const POWER_RESTORED_FRACTION = 0.5;
export const LASER_SHOT_COST = 40;
export const TUG_POWER_DRAW = 2.5; // battery units per sim-second while thrusting
export const SAIL_DEPLOY_COST = 30;
export const TUG_FUEL_MAX = 120;
export const TUG_FUEL_RATE = 0.6; // fuel per sim-second of thrust
export const TUG_FUEL_REGEN = 0.4; // fuel per sim-second while idle
export const TUG_THRUST = 0.0018; // km/s per sim-second * (targetMass + TUG_MASS)
export const TUG_MASS = 0.5; // t

// Solar storms
export const STORM_GAP_MIN = 80; // sim-seconds between storms
export const STORM_GAP_MAX = 160;
export const STORM_DUR_MIN = 30; // sim-seconds
export const STORM_DUR_MAX = 60;
export const STORM_BOOST_MIN = 150; // km of extra atmosphere
export const STORM_BOOST_MAX = 400;
export const STORM_MULT_MIN = 1.8;
export const STORM_MULT_MAX = 3;

interface CollisionPair {
  a: SimBody;
  b: SimBody;
  midpoint: Vec3;
  size: number;
}

function orbitFromRadius(
  radius: number,
  inclRad: number,
  lanRad: number,
  uRad: number,
): { pos: Vec3; vel: Vec3 } {
  const ci = Math.cos(inclRad);
  const si = Math.sin(inclRad);
  const cO = Math.cos(lanRad);
  const sO = Math.sin(lanRad);
  const cu = Math.cos(uRad);
  const su = Math.sin(uRad);

  const x = radius * (cO * cu - sO * su * ci);
  const y = radius * (sO * cu + cO * su * ci);
  const z = radius * (su * si);

  const v = Math.sqrt(MU / radius);
  const vx = v * (-cO * su - sO * cu * ci);
  const vy = v * (-sO * su + cO * cu * ci);
  const vz = v * (cu * si);

  return { pos: v3(x, y, z), vel: v3(vx, vy, vz) };
}

export function altitudeOf(pos: Vec3): number {
  return length(pos) - EARTH_RADIUS;
}

export function speedOf(body: SimBody): number {
  return length(body.vel);
}

class SpatialHash {
  cellSize = 16;
  private cells = new Map<number, number[]>();

  clear(): void {
    this.cells.clear();
  }

  insert(idx: number, x: number, y: number, z: number): void {
    const k = this.cellKey(x, y, z);
    let arr = this.cells.get(k);
    if (!arr) {
      arr = [];
      this.cells.set(k, arr);
    }
    arr.push(idx);
  }

  /** Indices of every body whose cell touches any of the given cell keys. */
  gather(keys: number[]): number[] {
    const out: number[] = [];
    for (const k of keys) {
      const arr = this.cells.get(k);
      if (arr) out.push(...arr);
    }
    return out;
  }

  cellKey(x: number, y: number, z: number): number {
    const ix = Math.floor(x / this.cellSize);
    const iy = Math.floor(y / this.cellSize);
    const iz = Math.floor(z / this.cellSize);
    return ((ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791)) & 0x7fffffff;
  }

  /** Keys of the 3x3x3 neighborhood around a point's cell. */
  neighborKeysFor(x: number, y: number, z: number): number[] {
    const ix = Math.floor(x / this.cellSize);
    const iy = Math.floor(y / this.cellSize);
    const iz = Math.floor(z / this.cellSize);
    const keys: number[] = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          keys.push(
            (((ix + dx) * 73856093) ^
              ((iy + dy) * 19349663) ^
              ((iz + dz) * 83492791)) &
              0x7fffffff,
          );
        }
      }
    }
    return keys;
  }
}

export class SimEngine {
  bodies: SimBody[] = [];
  bodyIndex = new Map<string, SimBody>();
  tugs: TugEntity[] = [];
  beams: BeamEntity[] = [];
  sweeps: SweepEntity[] = [];
  explosions: ExplosionEntity[] = [];
  tools: ToolState[] = [];
  stats: SimulationStats = emptyStats();
  mission: MissionState = emptyMission();
  power: PowerState = emptyPower();
  weather: WeatherState = emptyWeather();
  events: SimEvent[] = [];
  fsm = new MissionFSM();
  paused = false;
  speed = 1;

  private eventSeq = 0;
  private effectSeq = 0;
  private tugSeq = 0;
  private sweepSeq = 0;
  private sweepActive = false;
  private kesslerFired = false;
  private powerLowFired = false;
  private listeners = new Set<(ev: SimEvent) => void>();
  private accumulator = 0;
  private spatial = new SpatialHash();

  constructor(autostart = true) {
    if (autostart) {
      this.initTools();
      this.generateInitialState();
      this.recomputeStats();
      this.pushEvent(
        'MISSION_RESET',
        'Orbit initialized. Deploy cleanup tools and prevent Kessler Syndrome.',
        'info',
      );
    }
  }

  // ---------------------------------------------------------------- events

  onEvent(fn: (ev: SimEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private pushEvent(
    kind: SimEvent['kind'],
    message: string,
    severity: SimEvent['severity'],
    meta?: string,
  ): void {
    const ev: SimEvent = {
      id: this.eventSeq++,
      kind,
      message,
      severity,
      time: this.mission.elapsed,
      meta,
    };
    this.events.push(ev);
    if (this.events.length > 80) this.events.shift();
    this.listeners.forEach((fn) => fn(ev));
  }

  // --------------------------------------------------------------- lifecycle

  reset(): void {
    this.fsm.send('reset');
    this.syncStatus();
    this.bodies = [];
    this.bodyIndex.clear();
    this.tugs = [];
    this.beams = [];
    this.sweeps = [];
    this.sweepActive = false;
    this.explosions = [];
    this.events = [];
    this.kesslerFired = false;
    this.powerLowFired = false;
    this.accumulator = 0;
    this.effectSeq = 0;
    this.tugSeq = 0;
    this.sweepSeq = 0;
    this.power = emptyPower();
    this.weather = emptyWeather();
    this.stats = emptyStats();
    this.paused = false;
    this.initTools();
    this.generateInitialState();
    this.recomputeStats();
    this.pushEvent('MISSION_RESET', 'New simulation initialized.', 'info');
  }

  /** Pause/resume routed through the mission FSM (guards terminal states). */
  setPaused(paused: boolean): void {
    if (paused) this.fsm.send('pause');
    else this.fsm.send('resume');
    this.paused = this.fsm.isPaused;
    this.syncStatus();
  }

  private syncStatus(): void {
    this.mission.status =
      this.fsm.state === 'SUCCESS'
        ? 'SUCCESS'
        : this.fsm.state === 'FAILED'
          ? 'FAILED'
          : 'ACTIVE';
  }

  private initTools(): void {
    this.tools = [
      {
        id: 'ion-tug',
        type: 'ION_TUG',
        label: 'Ion Tug',
        status: 'AVAILABLE',
        cooldownLeft: 0,
        cooldown: 45,
        energy: TUG_FUEL_MAX,
        energyMax: TUG_FUEL_MAX,
        unlockAt: 0,
        unlocked: true,
        description:
          'Electrically tows debris into a decaying orbit until it burns up. Fuel-limited and mass-sensitive: light debris falls faster than heavy derelicts.',
      },
      {
        id: 'laser',
        type: 'LASER',
        label: 'Laser Ablation',
        status: 'AVAILABLE',
        cooldownLeft: 0,
        cooldown: 10,
        energy: BATTERY_MAX,
        energyMax: BATTERY_MAX,
        unlockAt: 30,
        unlocked: false,
        description:
          'Vaporizes small debris fragments instantly and ablates satellites/derelicts toward reentry. Drains the shared battery (40 per shot).',
      },
      {
        id: 'drag-sail',
        type: 'DRAG_SAIL',
        label: 'Drag Sail',
        status: 'AVAILABLE',
        cooldownLeft: 0,
        cooldown: 30,
        energy: BATTERY_MAX,
        energyMax: BATTERY_MAX,
        unlockAt: 60,
        unlocked: false,
        description:
          'Deploys a large sail that sharply increases atmospheric drag in LEO. Costs battery, single-use per object.',
      },
      {
        id: 'magnetic-sweep',
        type: 'MAGNETIC_SWEEP',
        label: 'Magnetic Sweep',
        status: 'AVAILABLE',
        cooldownLeft: 0,
        cooldown: 75,
        energy: BATTERY_MAX,
        energyMax: BATTERY_MAX,
        unlockAt: 120,
        unlocked: false,
        description:
          'Area field anchored to an object that drags every debris fragment within a wide radius down toward reentry. Drains battery while active.',
      },
      {
        id: 'net',
        type: 'NET',
        label: 'Net Launcher',
        status: 'AVAILABLE',
        cooldownLeft: 0,
        cooldown: 40,
        energy: BATTERY_MAX,
        energyMax: BATTERY_MAX,
        unlockAt: 200,
        unlocked: false,
        description:
          'Area capture: fires an expanding net that snares every small debris fragment within a large radius and burns them up. 60 battery per shot.',
      },
      {
        id: 'kinetic',
        type: 'KINETIC',
        label: 'Kinetic Rod',
        status: 'AVAILABLE',
        cooldownLeft: 0,
        cooldown: 25,
        energy: BATTERY_MAX,
        energyMax: BATTERY_MAX,
        unlockAt: 300,
        unlocked: false,
        description:
          'Smash a satellite or derelict with an orbital kinetic rod. Shatters it into a few fragments with boosted drag that decay fast, plus a small shockwave.',
      },
    ];
  }

  private tool(type: ToolType): ToolState | undefined {
    return this.tools.find((t) => t.type === type);
  }

  private addBody(body: SimBody): void {
    this.bodies.push(body);
    this.bodyIndex.set(body.id, body);
  }

  private removeBody(body: SimBody): void {
    body.removed = true;
    this.bodyIndex.delete(body.id);
  }

  // ------------------------------------------------------------- init state

  private generateInitialState(): void {
    const addSat = (
      id: string,
      label: string,
      type: BodyType,
      alt: number,
      incl: number,
      functional: boolean,
    ) => {
      const { pos, vel } = orbitFromRadius(
        EARTH_RADIUS + alt,
        incl,
        rand(0, Math.PI * 2),
        rand(0, Math.PI * 2),
      );
      this.addBody({
        id,
        type,
        label,
        pos,
        vel,
        prevPos: v3(),
        mass: functional ? rand(1, 3) : rand(1, 2),
        radius: type === 'SATELLITE' ? rand(3, 5) : rand(3, 4.5),
        dragBase: functional ? 1.2e-7 : 1.6e-7,
        sail: false,
        sailAge: 0,
        tug: false,
        toolTarget: false,
        source: 'INIT',
      });
    };

    const addDebris = (
      id: string,
      alt: number,
      incl: number,
      source: SimBody['source'],
    ) => {
      const { pos, vel } = orbitFromRadius(
        EARTH_RADIUS + alt,
        incl,
        rand(0, Math.PI * 2),
        rand(0, Math.PI * 2),
      );
      this.addBody({
        id,
        type: 'DEBRIS',
        label: id,
        pos,
        vel,
        prevPos: v3(),
        mass: rand(0.01, 0.2),
        radius: rand(4, 6.5),
        dragBase: 5e-8,
        sail: false,
        sailAge: 0,
        tug: false,
        toolTarget: false,
        source,
      });
    };

    for (let i = 0; i < 34; i++) {
      addSat(
        `sat-${i + 1}`,
        i % 5 === 0 ? `STARLINK-${1000 + i}` : `SAT-${i + 1}`,
        'SATELLITE',
        rand(400, 900),
        rand(0, 0.26),
        true,
      );
    }
    for (let i = 0; i < 8; i++) {
      addSat(`satm-${i + 1}`, `NAV-${i + 1}`, 'SATELLITE', rand(10000, 20000), rand(0, 0.35), true);
    }
    for (let i = 0; i < 4; i++) {
      addSat(`satg-${i + 1}`, `GEO-${i + 1}`, 'SATELLITE', 35786, rand(0, 0.05), true);
    }
    for (let i = 0; i < 70; i++) {
      addSat(
        `derelict-${i + 1}`,
        `DERELICT-${String(i + 1).padStart(3, '0')}`,
        'INACTIVE_SATELLITE',
        rand(380, 1000),
        rand(0, 0.3),
        false,
      );
    }

    let debrisSeq = 0;
    const band = (count: number, altMin: number, altMax: number, inclMax: number) => {
      for (let i = 0; i < count; i++) {
        const id = `FRAG-${String(debrisSeq++).padStart(4, '0')}`;
        addDebris(id, rand(altMin, altMax), rand(0, inclMax), 'INIT');
      }
    };
    band(600, 380, 1400, 0.3);
    band(150, 10000, 20000, 0.4);
    band(60, 35700, 35900, 0.08);

    const laser = orbitFromRadius(
      EARTH_RADIUS + 620,
      rand(0, 0.2),
      rand(0, Math.PI * 2),
      rand(0, Math.PI * 2),
    );
    this.addBody({
      id: 'laser-station',
      type: 'SATELLITE',
      label: 'OrbitTrash Laser Array',
      pos: laser.pos,
      vel: laser.vel,
      prevPos: v3(),
      mass: 2.5,
      radius: 5,
      dragBase: 0,
      sail: false,
      sailAge: 0,
      tug: false,
      toolTarget: false,
      protected: true,
      source: 'INIT',
    });

    const debris = this.bodies.filter((b) => b.type === 'DEBRIS').length;
    this.mission = {
      status: 'ACTIVE',
      initialDebris: debris,
      debrisWin: Math.max(1, Math.round(debris * 0.5)),
      debrisFail: Math.max(900, Math.round(debris * 2)),
      deadline: 300 * 60,
      elapsed: 0,
    };
    this.stats.deadline = this.mission.deadline;
  }

  // ---------------------------------------------------------------- main loop

  step(realDt: number): void {
    this.advanceEffects(realDt);

    if (this.mission.status !== 'ACTIVE' || this.paused) return;

    this.accumulator += realDt * SIM_TIME_SCALE * this.speed;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 60) {
      this.advance(STEP);
      this.accumulator -= STEP;
      steps++;
    }
    if (steps >= 60) this.accumulator = 0;
  }

  /** Run exactly one physics substep (used by tests and tooling). */
  tick(): void {
    this.advance(STEP);
  }

  private advance(dt: number): void {
    this.mission.elapsed += dt;
    this.updateTools(dt);
    this.updatePower(dt);
    this.updateTugs(dt);
    this.updateSweeps(dt);
    this.checkWeather(dt);
    this.integrate(dt);
    this.detectCollisions();
    this.removeReentry();
    this.recomputeStats();
    this.updateUnlocks();
    this.checkMission();
  }

  private advanceEffects(realDt: number): void {
    for (const beam of this.beams) beam.t += realDt;
    this.beams = this.beams.filter((b) => b.t < b.dur);

    for (const ex of this.explosions) ex.t += realDt;
    this.explosions = this.explosions.filter((e) => e.t < e.dur);
  }

  private updateTools(dt: number): void {
    for (const t of this.tools) {
      if (t.type !== 'ION_TUG') {
        t.energy = this.stats.battery;
        t.energyMax = this.stats.batteryMax;
      }
      if (t.type === 'ION_TUG') {
        const tug = this.tugs.find((tg) => tg.state === 'IDLE') ?? this.tugs[0];
        t.energy = tug ? tug.fuel : TUG_FUEL_MAX;
        t.energyMax = TUG_FUEL_MAX;
      }
      if (t.type === 'MAGNETIC_SWEEP' && this.sweepActive && t.status === 'AVAILABLE') {
        t.status = 'DEPLOYING';
      }
      if (t.status === 'COOLDOWN' || t.status === 'DEPLOYING') {
        t.cooldownLeft -= dt;
        if (t.cooldownLeft <= 0) {
          t.cooldownLeft = 0;
          t.status = 'AVAILABLE';
        }
      }
    }
  }

  /** Mark tools unlocked once their score threshold is crossed (sticky). */
  private updateUnlocks(): void {
    for (const t of this.tools) {
      if (t.unlocked || this.stats.score < t.unlockAt) continue;
      t.unlocked = true;
      this.pushEvent(
        'TOOL_UNLOCKED',
        `New cleanup technology unlocked: ${t.label}`,
        'success',
        t.type,
      );
    }
  }

  // ---------------------------------------------------------------- power

  private updatePower(dt: number): void {
    const p = this.power;
    p.panelAngle += PANEL_SPIN * dt;
    const pa = p.panelAngle;
    const nx = Math.cos(pa);
    const ny = 0.15 * Math.sin(pa);
    const nz = Math.sin(pa);
    const pl = Math.hypot(nx, ny, nz);
    p.panelNormal.x = nx / pl;
    p.panelNormal.y = ny / pl;
    p.panelNormal.z = nz / pl;

    p.sunAngle += SUN_SPIN * dt;
    const sx = Math.cos(p.sunAngle);
    const sz = Math.sin(p.sunAngle);
    const sl = Math.hypot(sx, 0.35, sz);
    p.sunDir.x = sx / sl;
    p.sunDir.y = 0.35 / sl;
    p.sunDir.z = sz / sl;

    const align = Math.max(0, dot(p.panelNormal, p.sunDir));
    const charge =
      SOLAR_BASE * align * (this.weather.active ? SOLAR_STORM_MULT : 1);

    p.battery = Math.min(p.batteryMax, p.battery + charge * dt);
    this.stats.battery = p.battery;
    this.stats.chargeRate = charge;

    if (p.battery <= p.batteryMax * POWER_LOW_FRACTION && !this.powerLowFired) {
      this.powerLowFired = true;
      this.pushEvent(
        'POWER_LOW',
        'CRITICAL BATTERY — solar panels are shadowed. Tools are shutting down until it recharges.',
        'danger',
      );
    } else if (
      this.powerLowFired &&
      p.battery >= p.batteryMax * POWER_RESTORED_FRACTION
    ) {
      this.powerLowFired = false;
      this.pushEvent(
        'POWER_LOW',
        'Battery restored — cleanup tools are back online.',
        'success',
      );
    }
  }

  private drainBattery(amount: number): void {
    this.power.battery = Math.max(0, this.power.battery - amount);
    this.stats.battery = this.power.battery;
    this.stats.energyUsed += amount;
  }

  private hasPower(): boolean {
    return this.power.battery > 0.5;
  }

  // ------------------------------------------------------------- weather

  private checkWeather(dt: number): void {
    const w = this.weather;
    if (!w.active) {
      w.nextIn -= dt;
      if (w.nextIn <= 0) {
        w.active = true;
        w.elapsed = 0;
        w.dur = rand(STORM_DUR_MIN, STORM_DUR_MAX);
        w.boostKm = rand(STORM_BOOST_MIN, STORM_BOOST_MAX);
        w.mult = rand(STORM_MULT_MIN, STORM_MULT_MAX);
        this.stats.storms++;
        this.pushEvent(
          'SOLAR_STORM',
          `SOLAR STORM — upper atmosphere expanded ${Math.round(w.boostKm)} km. LEO drag increased ${Math.round(w.mult * 100)}% and solar charging is degraded.`,
          'warning',
        );
      }
    } else {
      w.elapsed += dt;
      if (w.elapsed >= w.dur) {
        w.active = false;
        w.nextIn = rand(STORM_GAP_MIN, STORM_GAP_MAX);
        this.pushEvent(
          'SOLAR_STORM',
          'Solar storm subsided — drag and charging back to normal.',
          'info',
        );
      }
    }
    this.stats.stormActive = w.active;
    this.stats.stormTimeLeft = Math.max(0, w.dur - w.elapsed);
  }

  // ---------------------------------------------------------------- physics

  private integrate(dt: number): void {
    const dragTop = DRAG_START + (this.weather.active ? this.weather.boostKm : 0);
    const stormMult = this.weather.active ? this.weather.mult : 1;
    for (const b of this.bodies) {
      if (b.removed) continue;
      copyVec(b.prevPos, b.pos);

      const r = length(b.pos);
      const acc = -MU / (r * r * r);
      const sp = length(b.vel);

      b.vel.x += b.pos.x * acc * dt;
      b.vel.y += b.pos.y * acc * dt;
      b.vel.z += b.pos.z * acc * dt;

      const alt = r - EARTH_RADIUS;
      if (alt < dragTop) {
        const factor = Math.exp((dragTop - alt) / 140);
        const k = b.dragBase * factor * stormMult * sp * dt;
        b.vel.x -= b.vel.x * k;
        b.vel.y -= b.vel.y * k;
        b.vel.z -= b.vel.z * k;
      }

      b.pos.x += b.vel.x * dt;
      b.pos.y += b.vel.y * dt;
      b.pos.z += b.vel.z * dt;

      if (b.sail) b.sailAge += dt;
    }
  }

  // ---------------------------------------------------------------- tugs

  private updateTugs(dt: number): void {
    for (const tug of this.tugs) {
      if (tug.state === 'IDLE') {
        tug.fuel = Math.min(tug.fuelMax, tug.fuel + TUG_FUEL_REGEN * dt);
        continue;
      }
      const target = this.bodyIndex.get(tug.targetId ?? '');
      if (!target || target.removed) {
        tug.state = 'IDLE';
        tug.targetId = null;
        this.beginCooldown('ION_TUG');
        continue;
      }

      if (tug.state === 'TRANSIT') {
        if (tug.fuel > 0 && this.hasPower()) {
          tug.fuel = Math.max(0, tug.fuel - TUG_FUEL_RATE * dt);
          this.drainBattery(TUG_POWER_DRAW * dt);
          const d = sub(v3(), target.pos, tug.pos);
          const dd = length(d);
          if (dd < TUG_DOCK_DIST) {
            tug.state = 'DOCKED';
            target.tug = true;
            target.toolTarget = true;
            target.tugId = tug.id;
            this.pushEvent(
              'TOOL_DEPLOYED',
              `Ion tug docked with ${target.label} — towing it down.`,
              'info',
              'ION_TUG',
            );
          } else {
            const dir = normalize(d);
            const relX = tug.vel.x - target.vel.x;
            const relY = tug.vel.y - target.vel.y;
            const relZ = tug.vel.z - target.vel.z;
            const closing = dir.x * relX + dir.y * relY + dir.z * relZ;
            const desired = Math.min(TUG_CLOSE_MAX, dd * TUG_APPROACH_K);
            const a = clamp((desired - closing) / dt, -TUG_ACCEL, TUG_ACCEL);
            tug.vel.x += dir.x * a * dt;
            tug.vel.y += dir.y * a * dt;
            tug.vel.z += dir.z * a * dt;
          }
        }
        tug.pos.x += tug.vel.x * dt;
        tug.pos.y += tug.vel.y * dt;
        tug.pos.z += tug.vel.z * dt;
      } else {
        // DOCKED — mass-aware retrograde burn, fuel + battery limited
        if (tug.fuel <= 0) {
          tug.state = 'IDLE';
          tug.targetId = null;
          target.tug = false;
          target.toolTarget = false;
          this.beginCooldown('ION_TUG');
          this.pushEvent(
            'FUEL_LOW',
            `Ion tug ran out of propellant towing ${target.label}. It will regenerate.`,
            'warning',
          );
          continue;
        }
        if (!this.hasPower()) {
          tug.state = 'IDLE';
          tug.targetId = null;
          target.tug = false;
          target.toolTarget = false;
          this.beginCooldown('ION_TUG');
          this.pushEvent(
            'POWER_LOW',
            `Ion tug released ${target.label} — not enough battery to keep towing.`,
            'warning',
          );
          continue;
        }

        tug.pos.x = target.pos.x;
        tug.pos.y = target.pos.y;
        tug.pos.z = target.pos.z;
        const sp = length(target.vel);
        if (sp > 0.01) {
          tug.vel.x = target.vel.x;
          tug.vel.y = target.vel.y;
          tug.vel.z = target.vel.z;
          const burn = (TUG_THRUST * dt) / (target.mass + TUG_MASS);
          target.vel.x -= (target.vel.x / sp) * burn;
          target.vel.y -= (target.vel.y / sp) * burn;
          target.vel.z -= (target.vel.z / sp) * burn;
        }
        tug.fuel = Math.max(0, tug.fuel - TUG_FUEL_RATE * dt);
        this.drainBattery(TUG_POWER_DRAW * dt);
      }
    }
  }

  // -------------------------------------------------------------- sweeps

  /** Area-effect magnetic field: drags every debris fragment in range downward. */
  private updateSweeps(dt: number): void {
    for (const sweep of this.sweeps) {
      const anchor = this.bodyIndex.get(sweep.targetId);
      const dead =
        !anchor ||
        anchor.removed ||
        this.power.battery <= 0.5 ||
        sweep.timer >= sweep.dur;
      if (dead) {
        sweep.timer = sweep.dur;
        continue;
      }

      sweep.pos.x = anchor.pos.x;
      sweep.pos.y = anchor.pos.y;
      sweep.pos.z = anchor.pos.z;
      sweep.vel.x = anchor.vel.x;
      sweep.vel.y = anchor.vel.y;
      sweep.vel.z = anchor.vel.z;
      sweep.timer += dt;
      this.drainBattery(SWEEP_POWER_DRAW * dt);

      for (const b of this.bodies) {
        if (b.removed || b.type !== 'DEBRIS') continue;
        const d = dist(sweep.pos, b.pos);
        if (d > sweep.radius) continue;
        const pull = SWEEP_MAX_PULL * (1 - d / sweep.radius) * dt;
        const sp = length(b.vel);
        if (sp > 0.01 && pull > 0) {
          b.vel.x -= (b.vel.x / sp) * pull;
          b.vel.y -= (b.vel.y / sp) * pull;
          b.vel.z -= (b.vel.z / sp) * pull;
        }
        b.toolTarget = true;
      }
    }

    const before = this.sweeps.length;
    this.sweeps = this.sweeps.filter((s) => s.timer < s.dur);
    if (this.sweepActive && before > 0 && this.sweeps.length === 0) {
      this.sweepActive = false;
      this.beginCooldown('MAGNETIC_SWEEP');
      this.pushEvent(
        'TOOL_DEPLOYED',
        'Magnetic sweep shut down.',
        'info',
        'MAGNETIC_SWEEP',
      );
    }
  }

  // -------------------------------------------------------------- collisions

  private detectCollisions(): void {
    const active: SimBody[] = [];
    for (const b of this.bodies) if (!b.removed) active.push(b);

    this.spatial.clear();
    const SAMPLES = 5;
    for (let i = 0; i < active.length; i++) {
      const b = active[i];
      for (let s = 0; s < SAMPLES; s++) {
        const t = s / (SAMPLES - 1);
        this.spatial.insert(
          i,
          b.prevPos.x + (b.pos.x - b.prevPos.x) * t,
          b.prevPos.y + (b.pos.y - b.prevPos.y) * t,
          b.prevPos.z + (b.pos.z - b.prevPos.z) * t,
        );
      }
    }

    const pairs: CollisionPair[] = [];
    const destroyed = new Set<SimBody>();
    for (let i = 0; i < active.length; i++) {
      const a = active[i];
      if (destroyed.has(a)) continue;
      const keys = new Set<number>([
        ...this.spatial.neighborKeysFor(a.prevPos.x, a.prevPos.y, a.prevPos.z),
        ...this.spatial.neighborKeysFor(a.pos.x, a.pos.y, a.pos.z),
      ]);
      const cands = this.spatial.gather([...keys]);
      for (const j of cands) {
        if (j <= i) continue;
        const b = active[j];
        if (destroyed.has(b)) continue;
        const relX = a.vel.x - b.vel.x;
        const relY = a.vel.y - b.vel.y;
        const relZ = a.vel.z - b.vel.z;
        if (
          relX * relX + relY * relY + relZ * relZ <
          MIN_COLLISION_REL_SPEED * MIN_COLLISION_REL_SPEED
        ) {
          continue;
        }
        const sumR = a.radius + b.radius;
        if (segmentsWithin(a.prevPos, a.pos, b.prevPos, b.pos, sumR)) {
          destroyed.add(a);
          destroyed.add(b);
          pairs.push({
            a,
            b,
            midpoint: {
              x: (a.pos.x + b.pos.x) / 2,
              y: (a.pos.y + b.pos.y) / 2,
              z: (a.pos.z + b.pos.z) / 2,
            },
            size: sumR * 1.6,
          });
          break;
        }
      }
    }

    for (const pair of pairs) this.resolveCollision(pair);
  }

  private resolveCollision(pair: CollisionPair): void {
    const { a, b } = pair;
    const n = randInt(4, 9);
    const avgV = {
      x: (a.vel.x + b.vel.x) / 2,
      y: (a.vel.y + b.vel.y) / 2,
      z: (a.vel.z + b.vel.z) / 2,
    };

    this.stats.collisions++;
    if (
      (!a.protected && a.type === 'SATELLITE') ||
      (!b.protected && b.type === 'SATELLITE')
    )
      this.stats.score -= 5;
    this.stats.score -= 3;

    let spawned = 0;
    for (let i = 0; i < n; i++) {
      if (this.bodies.length >= MAX_BODIES) break;
      const id = `FRAG-${100000 + this.effectSeq++}`;
      this.addBody({
        id,
        type: 'DEBRIS',
        label: id,
        pos: {
          x: pair.midpoint.x + rand(-0.3, 0.3),
          y: pair.midpoint.y + rand(-0.3, 0.3),
          z: pair.midpoint.z + rand(-0.3, 0.3),
        },
        vel: {
          x: avgV.x + rand(-0.25, 0.25),
          y: avgV.y + rand(-0.25, 0.25),
          z: avgV.z + rand(-0.25, 0.25),
        },
        prevPos: { ...pair.midpoint },
        mass: (a.mass + b.mass) / n / 10,
        radius: rand(1.2, 2.2),
        dragBase: 5e-8,
        sail: false,
        sailAge: 0,
        tug: false,
        toolTarget: false,
        source: 'FRAGMENT',
      });
      spawned++;
    }

    if (!a.protected) this.removeBody(a);
    if (!b.protected) this.removeBody(b);

    this.explosions.push({
      id: `boom-${this.effectSeq++}`,
      pos: { ...pair.midpoint },
      t: 0,
      dur: 0.9,
      size: pair.size,
    });

    this.pushEvent(
      'COLLISION',
      `${a.label} collided with ${b.label} — ${spawned} new fragments.`,
      spawned >= 9 ? 'danger' : 'warning',
    );

    if (
      !this.kesslerFired &&
      this.stats.debrisCount + spawned > this.mission.initialDebris * 1.2
    ) {
      this.kesslerFired = true;
      this.stats.kessler = true;
      this.pushEvent(
        'KESSLER',
        'KESSLER SYNDROME — chain-reaction collisions are escalating!',
        'danger',
      );
    }
  }

  private removeReentry(): void {
    for (const b of this.bodies) {
      if (b.removed || b.protected) continue;
      const r = length(b.pos);
      if (r < EARTH_RADIUS + REENTRY_ALT || r > ESCAPE_RADIUS) {
        this.removeBody(b);
        this.stats.removals++;
        if (b.toolTarget) {
          this.stats.score += 10;
        } else {
          this.stats.score += 5;
        }
        this.explosions.push({
          id: `reentry-${this.effectSeq++}`,
          pos: { ...b.pos },
          t: 0,
          dur: 0.7,
          size: 2.5,
        });
        this.pushEvent(
          'OBJECT_REMOVED',
          b.toolTarget
            ? `${b.label} deorbited by cleanup tools. +10`
            : `${b.label} reentered the atmosphere. +5`,
          'success',
        );
      }
    }
  }

  private recomputeStats(): void {
    let debris = 0;
    let active = 0;
    let inactive = 0;
    let total = 0;
    for (const b of this.bodies) {
      if (b.removed) continue;
      total++;
      if (b.type === 'DEBRIS') debris++;
      else if (b.type === 'SATELLITE') active++;
      else inactive++;
    }
    this.stats.debrisCount = debris;
    this.stats.activeSatellites = active;
    this.stats.inactiveSatellites = inactive;
    this.stats.objectsInOrbit = total;
    this.stats.elapsed = this.mission.elapsed;

    const tug = this.tugs.find((tg) => tg.state === 'IDLE') ?? this.tugs[0];
    this.stats.tugFuel = tug ? tug.fuel : TUG_FUEL_MAX;
    this.stats.tugFuelMax = TUG_FUEL_MAX;
  }

  private checkMission(): void {
    const m = this.mission;
    if (!this.fsm.isRunning) return;
    if (this.stats.debrisCount >= m.debrisFail) {
      if (this.fsm.send('lose').ok) {
        m.reason = 'Kessler chain reaction out of control';
        this.syncStatus();
        this.pushEvent(
          'MISSION_FAILED',
          'Mission failed — the debris chain reaction became uncontrollable.',
          'danger',
        );
      }
      return;
    }
    if (this.stats.debrisCount <= m.debrisWin) {
      if (this.fsm.send('win').ok) {
        this.syncStatus();
        this.stats.score += 200;
        this.pushEvent(
          'MISSION_SUCCESS',
          `Mission complete! Debris reduced to ${this.stats.debrisCount}. +200 bonus`,
          'success',
        );
      }
      return;
    }
    if (m.elapsed >= m.deadline) {
      if (this.fsm.send('lose').ok) {
        m.reason = 'Time expired';
        this.syncStatus();
        this.pushEvent(
          'MISSION_FAILED',
          'Mission failed — time ran out before the debris threshold was reached.',
          'danger',
        );
      }
    }
  }

  private beginCooldown(type: ToolType): void {
    const t = this.tool(type);
    if (!t) return;
    t.status = 'COOLDOWN';
    t.cooldownLeft = t.cooldown;
  }

  // ---------------------------------------------------------------- deploy

  deployTool(
    type: ToolType,
    targetId: string,
  ): { ok: boolean; reason?: string } {
    switch (type) {
      case 'ION_TUG':
        return this.deployTug(targetId);
      case 'LASER':
        return this.deployLaser(targetId);
      case 'DRAG_SAIL':
        return this.deploySail(targetId);
      case 'MAGNETIC_SWEEP':
        return this.deploySweep(targetId);
      case 'NET':
        return this.deployNet(targetId);
      case 'KINETIC':
        return this.deployKinetic(targetId);
    }
  }

  /** Rejects the deploy when the tool's score threshold has not been reached. */
  private unlockGate(type: ToolType): { ok: boolean; reason?: string } | null {
    const t = this.tool(type);
    if (!t) return { ok: false, reason: 'Tool unavailable.' };
    if (!t.unlocked && this.stats.score < t.unlockAt) {
      return {
        ok: false,
        reason: `${t.label} locked — earn ${t.unlockAt} points to unlock it.`,
      };
    }
    return null;
  }

  deployTug(targetId: string): { ok: boolean; reason?: string } {
    const t = this.tool('ION_TUG');
    const gate = this.unlockGate('ION_TUG');
    if (gate) return gate;
    const b = this.bodyIndex.get(targetId);
    if (!t || t.status !== 'AVAILABLE') {
      return { ok: false, reason: 'Ion tug is busy.' };
    }
    if (!b || b.removed) return { ok: false, reason: 'Target no longer exists.' };
    if (b.tug) return { ok: false, reason: 'Target is already being towed.' };
    if (b.id === 'laser-station') {
      return { ok: false, reason: 'Cannot tug the laser array.' };
    }
    const idle = this.tugs.find((tg) => tg.state === 'IDLE');
    if (idle && idle.fuel <= 2) {
      return { ok: false, reason: 'Ion tug fuel depleted — regenerating.' };
    }

    let tug = idle;
    if (!tug) {
      tug = {
        id: `tug-${this.tugSeq++}`,
        targetId,
        state: 'TRANSIT',
        pos: { x: b.pos.x + 12, y: b.pos.y, z: b.pos.z },
        vel: { ...b.vel },
        timer: 0,
        fuel: TUG_FUEL_MAX,
        fuelMax: TUG_FUEL_MAX,
      };
      this.tugs.push(tug);
    } else {
      tug.targetId = targetId;
      tug.state = 'TRANSIT';
      tug.pos = { x: b.pos.x + 12, y: b.pos.y, z: b.pos.z };
      tug.vel = { ...b.vel };
    }

    t.status = 'DEPLOYING';
    t.cooldownLeft = t.cooldown;
    this.pushEvent(
      'TOOL_DEPLOYED',
      `Ion tug dispatched to ${b.label} (${b.mass.toFixed(2)} t).`,
      'info',
      'ION_TUG',
    );
    return { ok: true };
  }

  deployLaser(targetId: string): { ok: boolean; reason?: string } {
    const t = this.tool('LASER');
    const gate = this.unlockGate('LASER');
    if (gate) return gate;
    const b = this.bodyIndex.get(targetId);
    const station = this.bodyIndex.get('laser-station');
    if (!t || t.status !== 'AVAILABLE') {
      return { ok: false, reason: 'Laser is cooling down.' };
    }
    if (!b || b.removed) return { ok: false, reason: 'Target no longer exists.' };
    if (b.protected) return { ok: false, reason: 'Cannot target the laser array.' };
    if (!station || station.removed) {
      return { ok: false, reason: 'The laser array has been destroyed.' };
    }
    if (!this.hasPower()) {
      return { ok: false, reason: 'Battery depleted — solar panels are recharging.' };
    }
    if (this.power.battery < LASER_SHOT_COST) {
      return {
        ok: false,
        reason: `Insufficient battery (${Math.round(this.power.battery)}/${BATTERY_MAX}). Solar panels are recharging.`,
      };
    }

    this.drainBattery(LASER_SHOT_COST);
    t.status = 'COOLDOWN';
    t.cooldownLeft = t.cooldown;
    this.stats.laserShots++;

    this.beams.push({
      id: `beam-${this.effectSeq++}`,
      targetId,
      t: 0,
      dur: 0.7,
    });
    this.explosions.push({
      id: `hit-${this.effectSeq++}`,
      pos: { ...b.pos },
      t: 0,
      dur: 0.5,
      size: 1.8,
    });

    if (b.type === 'DEBRIS') {
      this.removeBody(b);
      this.stats.removals++;
      this.stats.score += 10;
      this.pushEvent(
        'OBJECT_REMOVED',
        `Laser vaporized ${b.label}. +10`,
        'success',
      );
      return { ok: true };
    }

    const sp = length(b.vel);
    if (sp > 0.01) {
      b.vel.x -= (b.vel.x / sp) * LASER_NUDGE;
      b.vel.y -= (b.vel.y / sp) * LASER_NUDGE;
      b.vel.z -= (b.vel.z / sp) * LASER_NUDGE;
    }
    b.toolTarget = true;

    this.pushEvent(
      'TOOL_DEPLOYED',
      `Laser ablation struck ${b.label}. Battery ${Math.round(this.power.battery)}/${BATTERY_MAX}.`,
      'info',
      'LASER',
    );
    return { ok: true };
  }

  deploySail(targetId: string): { ok: boolean; reason?: string } {
    const t = this.tool('DRAG_SAIL');
    const gate = this.unlockGate('DRAG_SAIL');
    if (gate) return gate;
    const b = this.bodyIndex.get(targetId);
    if (!t || t.status !== 'AVAILABLE') {
      return { ok: false, reason: 'Drag sail is on cooldown.' };
    }
    if (!b || b.removed) return { ok: false, reason: 'Target no longer exists.' };
    if (b.protected) return { ok: false, reason: 'Cannot deploy a sail on the laser array.' };
    if (altitudeOf(b.pos) > 2000) {
      return { ok: false, reason: 'Drag sails only work in low Earth orbit (< 2000 km).' };
    }
    if (b.sail) return { ok: false, reason: 'Target already has a sail.' };
    if (this.power.battery < SAIL_DEPLOY_COST) {
      return { ok: false, reason: 'Battery too low to deploy the sail.' };
    }

    this.drainBattery(SAIL_DEPLOY_COST);
    b.sail = true;
    b.sailAge = 0;
    b.dragBase *= SAIL_DRAG_MULT;
    b.toolTarget = true;

    t.status = 'COOLDOWN';
    t.cooldownLeft = t.cooldown;
    this.pushEvent('TOOL_DEPLOYED', `Drag sail deployed on ${b.label}.`, 'info', 'DRAG_SAIL');
    return { ok: true };
  }

  deploySweep(targetId: string): { ok: boolean; reason?: string } {
    const t = this.tool('MAGNETIC_SWEEP');
    const gate = this.unlockGate('MAGNETIC_SWEEP');
    if (gate) return gate;
    const b = this.bodyIndex.get(targetId);
    if (this.sweepActive || this.sweeps.length > 0) {
      return { ok: false, reason: 'A magnetic sweep is already active.' };
    }
    if (!t || t.status !== 'AVAILABLE') {
      return { ok: false, reason: 'Magnetic sweep is on cooldown.' };
    }
    if (!b || b.removed) return { ok: false, reason: 'Target no longer exists.' };
    if (b.protected) return { ok: false, reason: 'Cannot anchor the sweep on the laser array.' };
    if (!this.hasPower()) {
      return { ok: false, reason: 'Battery depleted — solar panels are recharging.' };
    }
    if (this.power.battery < SWEEP_MIN_START_BATTERY) {
      return { ok: false, reason: 'Battery too low to start the sweep.' };
    }

    this.sweeps.push({
      id: `sweep-${this.sweepSeq++}`,
      targetId,
      pos: { ...b.pos },
      vel: { ...b.vel },
      radius: SWEEP_RADIUS,
      timer: 0,
      dur: SWEEP_DUR,
    });
    this.sweepActive = true;
    t.status = 'DEPLOYING';
    t.cooldownLeft = t.cooldown;
    this.pushEvent(
      'TOOL_DEPLOYED',
      `Magnetic sweep anchored to ${b.label} — pulling debris down within ${SWEEP_RADIUS} km.`,
      'info',
      'MAGNETIC_SWEEP',
    );
    return { ok: true };
  }

  deployNet(targetId: string): { ok: boolean; reason?: string } {
    const t = this.tool('NET');
    const gate = this.unlockGate('NET');
    if (gate) return gate;
    const b = this.bodyIndex.get(targetId);
    if (!t || t.status !== 'AVAILABLE') {
      return { ok: false, reason: 'Net launcher is on cooldown.' };
    }
    if (!b || b.removed) return { ok: false, reason: 'Target no longer exists.' };
    if (b.protected) return { ok: false, reason: 'Cannot net the laser array.' };
    if (this.power.battery < NET_COST) {
      return { ok: false, reason: 'Battery too low to fire the net.' };
    }

    this.drainBattery(NET_COST);
    t.status = 'COOLDOWN';
    t.cooldownLeft = t.cooldown;
    this.beams.push({
      id: `net-${this.effectSeq++}`,
      targetId,
      t: 0,
      dur: 0.9,
    });

    let captured = 0;
    for (const body of this.bodies) {
      if (body.removed || body.type !== 'DEBRIS') continue;
      if (body.protected) continue;
      if (dist(b.pos, body.pos) > NET_RADIUS) continue;
      this.removeBody(body);
      this.stats.removals++;
      this.stats.score += 10;
      this.explosions.push({
        id: `capture-${this.effectSeq++}`,
        pos: { ...body.pos },
        t: 0,
        dur: 0.6,
        size: 2.2,
      });
      captured++;
      if (captured >= NET_MAX_CAPTURES) break;
    }

    if (captured > 0) {
      this.pushEvent(
        'OBJECT_REMOVED',
        `Net snared ${captured} debris fragment${captured === 1 ? '' : 's'}. +${captured * 10}`,
        'success',
      );
    } else {
      this.pushEvent(
        'TOOL_DEPLOYED',
        `Net deployed around ${b.label} — no debris in range.`,
        'warning',
        'NET',
      );
    }
    return { ok: true };
  }

  deployKinetic(targetId: string): { ok: boolean; reason?: string } {
    const t = this.tool('KINETIC');
    const gate = this.unlockGate('KINETIC');
    if (gate) return gate;
    const b = this.bodyIndex.get(targetId);
    if (!t || t.status !== 'AVAILABLE') {
      return { ok: false, reason: 'Kinetic rod launcher is on cooldown.' };
    }
    if (!b || b.removed) return { ok: false, reason: 'Target no longer exists.' };
    if (b.protected) return { ok: false, reason: 'Cannot target the laser array.' };
    if (b.type === 'DEBRIS') {
      return { ok: false, reason: 'Kinetic rods are for large objects — use the laser on fragments.' };
    }
    if (this.power.battery < KINETIC_COST) {
      return { ok: false, reason: 'Battery too low to launch the rod.' };
    }

    this.drainBattery(KINETIC_COST);
    t.status = 'COOLDOWN';
    t.cooldownLeft = t.cooldown;
    this.beams.push({
      id: `rod-${this.effectSeq++}`,
      targetId,
      t: 0,
      dur: 0.6,
    });

    let shock = 0;
    for (const body of this.bodies) {
      if (body.removed || body.type !== 'DEBRIS') continue;
      const d = dist(b.pos, body.pos);
      if (d > KINETIC_SHOCK_RADIUS) continue;
      const kick = KINETIC_SHOCK_NUDGE * (1 - d / KINETIC_SHOCK_RADIUS);
      const sp = length(body.vel);
      if (sp > 0.01 && kick > 0) {
        body.vel.x -= (body.vel.x / sp) * kick;
        body.vel.y -= (body.vel.y / sp) * kick;
        body.vel.z -= (body.vel.z / sp) * kick;
      }
      body.toolTarget = true;
      shock++;
    }

    let frags = 0;
    for (let i = 0; i < KINETIC_FRAGS; i++) {
      if (this.bodies.length >= MAX_BODIES) break;
      this.addBody({
        id: `kin-${this.effectSeq++}`,
        type: 'DEBRIS',
        label: `KIN-${this.effectSeq}`,
        pos: {
          x: b.pos.x + rand(-0.2, 0.2),
          y: b.pos.y + rand(-0.2, 0.2),
          z: b.pos.z + rand(-0.2, 0.2),
        },
        vel: {
          x: b.vel.x + rand(-0.08, 0.08),
          y: b.vel.y + rand(-0.08, 0.08),
          z: b.vel.z + rand(-0.08, 0.08),
        },
        prevPos: { ...b.pos },
        mass: b.mass / KINETIC_FRAGS / 10,
        radius: rand(2, 3),
        dragBase: (b.dragBase || 5e-8) * KINETIC_FRAG_DRAG,
        sail: false,
        sailAge: 0,
        tug: false,
        toolTarget: true,
        source: 'TOOL',
      });
      frags++;
    }

    this.removeBody(b);
    this.stats.removals++;
    this.stats.score += 10;
    this.explosions.push({
      id: `shatter-${this.effectSeq++}`,
      pos: { ...b.pos },
      t: 0,
      dur: 0.9,
      size: 6,
    });
    this.pushEvent(
      'OBJECT_REMOVED',
      `Kinetic rod shattered ${b.label} — ${frags} fast-decaying fragments. +10`,
      'success',
    );
    return { ok: true };
  }

  deployActiveTool(targetId: string): { ok: boolean; reason?: string } {
    return this.deployTug(targetId);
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

/** Approximate swept distance check between two segments. */
function segmentsWithin(
  p1: Vec3,
  p2: Vec3,
  q1: Vec3,
  q2: Vec3,
  maxDist: number,
): boolean {
  const d1 = { x: p2.x - p1.x, y: p2.y - p1.y, z: p2.z - p1.z };
  const d2 = { x: q2.x - q1.x, y: q2.y - q1.y, z: q2.z - q1.z };
  const r = { x: p1.x - q1.x, y: p1.y - q1.y, z: p1.z - q1.z };

  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);

  if (a <= 1e-12 && e <= 1e-12) return dist(p1, q1) <= maxDist;
  if (a <= 1e-12) {
    const t = f / e;
    const ct = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = p1.x - (q1.x + d2.x * ct);
    const dy = p1.y - (q1.y + d2.y * ct);
    const dz = p1.z - (q1.z + d2.z * ct);
    return Math.sqrt(dx * dx + dy * dy + dz * dz) <= maxDist;
  }

  const c = dot(d1, r);
  let s: number;
  if (e <= 1e-12) {
    s = Math.min(1, Math.max(0, -c / a));
    const px = p1.x + d1.x * s;
    const py = p1.y + d1.y * s;
    const pz = p1.z + d1.z * s;
    const dx = px - q1.x;
    const dy = py - q1.y;
    const dz = pz - q1.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) <= maxDist;
  }

  const b = dot(d1, d2);
  const denom = a * e - b * b;
  s = Math.min(1, Math.max(0, (b * f - c * e) / (Math.abs(denom) || 1e-12)));
  const t = Math.min(1, Math.max(0, (b * s + f) / e));
  const px = p1.x + d1.x * s;
  const py = p1.y + d1.y * s;
  const pz = p1.z + d1.z * s;
  const qx = q1.x + d2.x * t;
  const qy = q1.y + d2.y * t;
  const qz = q1.z + d2.z * t;
  const dx = px - qx;
  const dy = py - qy;
  const dz = pz - qz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) <= maxDist;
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
    battery: BATTERY_MAX * BATTERY_START_FRACTION,
    batteryMax: BATTERY_MAX,
    chargeRate: 0,
    tugFuel: TUG_FUEL_MAX,
    tugFuelMax: TUG_FUEL_MAX,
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
    battery: BATTERY_MAX * BATTERY_START_FRACTION,
    batteryMax: BATTERY_MAX,
    chargeRate: 0,
    panelAngle: rand(0, Math.PI * 2),
    panelNormal: v3(1, 0, 0),
    sunAngle: rand(0, Math.PI * 2),
    sunDir: v3(1, 0, 0),
  };
}

function emptyWeather(): WeatherState {
  return {
    active: false,
    elapsed: 0,
    dur: 0,
    boostKm: 0,
    mult: 1,
    nextIn: rand(STORM_GAP_MIN, STORM_GAP_MAX),
  };
}

export function createEngine(): SimEngine {
  return new SimEngine();
}
