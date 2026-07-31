import { describe, it, expect } from 'vitest';
import {
  SimEngine,
  EARTH_RADIUS,
  BATTERY_MAX,
  SOLAR_BASE,
  SOLAR_STORM_MULT,
  TUG_FUEL_MAX,
} from './engine';
import type { SimBody } from '../types';

function clearBodies(eng: SimEngine): void {
  eng.bodies.length = 0;
  eng.bodyIndex.clear();
  eng.tugs = [];
  eng.beams = [];
  eng.explosions = [];
}

function addBody(eng: SimEngine, body: SimBody): void {
  eng.bodies.push(body);
  eng.bodyIndex.set(body.id, body);
}

function makeBody(
  id: string,
  pos: [number, number, number],
  vel: [number, number, number],
  opts: Partial<SimBody> = {},
): SimBody {
  return {
    id,
    type: opts.type ?? 'DEBRIS',
    label: id,
    pos: { x: pos[0], y: pos[1], z: pos[2] },
    vel: { x: vel[0], y: vel[1], z: vel[2] },
    prevPos: { x: pos[0], y: pos[1], z: pos[2] },
    mass: opts.mass ?? 1,
    radius: opts.radius ?? 1,
    dragBase: opts.dragBase ?? 0,
    sail: opts.sail ?? false,
    sailAge: opts.sailAge ?? 0,
    tug: opts.tug ?? false,
    toolTarget: opts.toolTarget ?? false,
    source: opts.source ?? 'INIT',
  };
}

describe('battery & solar power', () => {
  it('charges when the panels face the sun', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.power.panelAngle = 0; // normal ~ (1, 0, 0)
    eng.power.sunAngle = 0; // sunDir ~ (0.94, 0.33, 0) → near-aligned
    const before = eng.power.battery;

    eng.tick();

    expect(eng.power.battery).toBeGreaterThan(before);
    expect(eng.stats.battery).toBeCloseTo(eng.power.battery, 6);
    expect(eng.stats.chargeRate).toBeGreaterThan(SOLAR_BASE * 0.5);
  });

  it('produces no charge when panels are perpendicular to the sun', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.power.panelAngle = Math.PI / 2; // normal ~ (0, ~0.15, 1)
    eng.power.sunAngle = -Math.PI / 2; // sunDir ~ (0, 0.35, -1) → anti-aligned
    const before = eng.power.battery;

    eng.tick();

    expect(eng.power.battery).toBeCloseTo(before, 2);
    expect(eng.stats.chargeRate).toBeLessThan(0.01);
  });

  it('caps the battery at its maximum', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.power.battery = BATTERY_MAX - 1;
    eng.power.panelAngle = 0;
    eng.power.sunAngle = 0;

    eng.tick();

    expect(eng.power.battery).toBe(BATTERY_MAX);
  });

  it('emits a POWER_LOW event when the battery drops below 10%', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.power.battery = BATTERY_MAX * 0.1;

    eng.tick();

    const ev = eng.events.find((e) => e.kind === 'POWER_LOW');
    expect(ev).toBeDefined();
    expect(ev!.severity).toBe('danger');
  });

  it('announces when power is restored', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.power.battery = BATTERY_MAX * 0.05;
    eng.tick();
    eng.power.battery = BATTERY_MAX * 0.9;

    eng.tick();

    const restored = eng.events.filter((e) => e.kind === 'POWER_LOW');
    expect(restored.length).toBeGreaterThanOrEqual(2);
  });
});

describe('solar storms', () => {
  it('activates when the timer elapses', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.weather.nextIn = 0.5;

    eng.tick();

    expect(eng.weather.active).toBe(true);
    expect(eng.stats.stormActive).toBe(true);
    expect(eng.stats.storms).toBe(1);
    const ev = eng.events.find((e) => e.kind === 'SOLAR_STORM');
    expect(ev).toBeDefined();
    expect(ev!.severity).toBe('warning');
  });

  it('degrades solar charging while the storm is active', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.power.panelAngle = 0;
    eng.power.sunAngle = 0;
    eng.weather.active = true;

    eng.tick();

    expect(eng.stats.chargeRate).toBeGreaterThan(0);
    expect(eng.stats.chargeRate).toBeLessThan(SOLAR_BASE);
    expect(eng.stats.chargeRate).toBeLessThan(SOLAR_BASE * SOLAR_STORM_MULT);
  });

  it('boosts atmospheric drag so debris decays faster', () => {
    const normal = new SimEngine();
    const storm = new SimEngine();
    for (const eng of [normal, storm]) clearBodies(eng);
    const r = EARTH_RADIUS + 420;
    const v = Math.sqrt(398600.4418 / r);
    const mk = (id: string) =>
      makeBody(id, [r, 0, 0], [0, v, 0], { dragBase: 4e-7, radius: 1 });
    addBody(normal, mk('a'));
    addBody(storm, mk('b'));
    storm.weather.active = true;
    storm.weather.dur = 1000;
    storm.weather.boostKm = 400;
    storm.weather.mult = 3;

    for (let i = 0; i < 200; i++) {
      normal.tick();
      storm.tick();
    }

    const altN =
      Math.sqrt(normal.bodies[0].pos.x ** 2 + normal.bodies[0].pos.y ** 2 + normal.bodies[0].pos.z ** 2) -
      EARTH_RADIUS;
    const altS =
      Math.sqrt(storm.bodies[0].pos.x ** 2 + storm.bodies[0].pos.y ** 2 + storm.bodies[0].pos.z ** 2) -
      EARTH_RADIUS;
    expect(altS).toBeLessThan(altN);
  });

  it('ends and schedules the next storm gap', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.weather.active = true;
    eng.weather.elapsed = eng.weather.dur - 0.5;

    eng.tick();

    expect(eng.weather.active).toBe(false);
    expect(eng.stats.stormActive).toBe(false);
  });
});

describe('ion tug fuel & mass sensitivity', () => {
  it('light debris deorbits, heavy derelicts do not', () => {
    const light = new SimEngine();
    clearBodies(light);
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    const b = makeBody('light', [r, 0, 0], [0, v, 0], { mass: 1 });
    addBody(light, b);
    expect(light.deployTug('light').ok).toBe(true);
    for (let i = 0; i < 400 && !b.removed; i++) light.tick();
    expect(b.removed).toBe(true);

    const heavy = new SimEngine();
    clearBodies(heavy);
    const h = makeBody('heavy', [r, 0, 0], [0, v, 0], { mass: 10 });
    addBody(heavy, h);
    expect(heavy.deployTug('heavy').ok).toBe(true);
    for (let i = 0; i < 400 && !h.removed; i++) heavy.tick();
    expect(h.removed ?? false).toBe(false);
  });

  it('runs out of propellant on a very heavy object and releases it', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    const h = makeBody('h', [r, 0, 0], [0, v, 0], { mass: 200 });
    addBody(eng, h);
    expect(eng.deployTug('h').ok).toBe(true);

    for (let i = 0; i < 5000 && !h.toolTarget; i++) eng.tick();
    expect(h.toolTarget).toBe(true);

    for (let i = 0; i < 2000 && eng.tugs[0].state !== 'IDLE'; i++) eng.tick();

    const tug = eng.tugs[0];
    expect(tug.state).toBe('IDLE');
    expect(h.toolTarget).toBe(false);
    expect(tug.fuel).toBeLessThan(1);
    expect(eng.stats.tugFuel).toBeLessThan(1);
    const ev = eng.events.find((e) => e.kind === 'FUEL_LOW');
    expect(ev).toBeDefined();
    expect(ev!.severity).toBe('warning');
  });

  it('regenerates propellant while idle', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    const h = makeBody('h', [r, 0, 0], [0, v, 0], { mass: 200 });
    addBody(eng, h);
    eng.deployTug('h');
    for (let i = 0; i < 5000 && !h.toolTarget; i++) eng.tick();
    for (let i = 0; i < 2000 && eng.tugs[0].state !== 'IDLE'; i++) eng.tick();
    const spent = eng.tugs[0].fuel;
    const idle = eng.tugs[0].state;

    for (let i = 0; i < 100; i++) eng.tick();

    expect(idle).toBe('IDLE');
    expect(eng.tugs[0].fuel).toBeGreaterThan(spent);
    expect(eng.stats.tugFuel).toBeLessThanOrEqual(TUG_FUEL_MAX);
  });

  it('tows are refused while the tug is busy or depleted', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    const h = makeBody('h', [r, 0, 0], [0, v, 0], { mass: 200 });
    const other = makeBody('o', [r, 0, 0], [0, v, 0], { mass: 1 });
    addBody(eng, h);
    addBody(eng, other);
    eng.deployTug('h');

    const second = eng.deployTug('o');
    expect(second.ok).toBe(false);
  });
});
