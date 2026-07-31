import { describe, it, expect } from 'vitest';
import { SimEngine, EARTH_RADIUS, BATTERY_MAX } from './engine';
import type { SimBody, ToolType } from '../types';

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
  const body: SimBody = {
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
    protected: opts.protected ?? false,
    source: opts.source ?? 'INIT',
  };
  return body;
}

describe('orbital mechanics', () => {
  it('keeps a circular LEO orbit roughly stable over many steps', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('test', [r, 0, 0], [0, v, 0]));

    for (let i = 0; i < 3000; i++) eng.tick();

    const b = eng.bodies[0];
    const alt = Math.sqrt(b.pos.x ** 2 + b.pos.y ** 2 + b.pos.z ** 2) - EARTH_RADIUS;
    expect(alt).toBeGreaterThan(380);
    expect(alt).toBeLessThan(420);

    const speed = Math.sqrt(b.vel.x ** 2 + b.vel.y ** 2 + b.vel.z ** 2);
    expect(speed).toBeGreaterThan(v * 0.98);
    expect(speed).toBeLessThan(v * 1.02);
  });

  it('applies drag only in the low-atmosphere band', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('low', [r, 0, 0], [0, v, 0], { dragBase: 4e-7 }));
    addBody(eng, makeBody('high', [EARTH_RADIUS + 3000, 0, 0], [0, Math.sqrt(398600.4418 / (EARTH_RADIUS + 3000)), 0], { dragBase: 4e-7 }));

    for (let i = 0; i < 400; i++) eng.tick();

    const low = eng.bodies.find((b) => b.id === 'low')!;
    const high = eng.bodies.find((b) => b.id === 'high')!;
    const altLow = Math.sqrt(low.pos.x ** 2 + low.pos.y ** 2 + low.pos.z ** 2) - EARTH_RADIUS;
    const altHigh = Math.sqrt(high.pos.x ** 2 + high.pos.y ** 2 + high.pos.z ** 2) - EARTH_RADIUS;
    expect(altLow).toBeLessThan(498);
    expect(altHigh).toBeGreaterThan(2960);
  });
});

describe('collisions', () => {
  it('destroys intersecting bodies and spawns fragments', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    addBody(eng, makeBody('a', [EARTH_RADIUS + 600, 0, 0], [0, 7.5, 0], { radius: 1 }));
    addBody(eng, makeBody('b', [EARTH_RADIUS + 600, 1.5, 0], [0, -7.5, 0], { radius: 1 }));

    eng.tick();

    expect(eng.bodies.find((b) => b.id === 'a')?.removed).toBe(true);
    expect(eng.bodies.find((b) => b.id === 'b')?.removed).toBe(true);
    expect(eng.stats.collisions).toBe(1);
    expect(eng.stats.debrisCount).toBeGreaterThan(0);
  });

  it('does not collide objects on widely separated orbits', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 600;
    addBody(eng, makeBody('a', [r, 0, 0], [0, 7.5, 0], { radius: 1 }));
    addBody(eng, makeBody('b', [r, 4000, 0], [0, -7.5, 0], { radius: 1 }));

    for (let i = 0; i < 60; i++) eng.tick();

    expect(eng.stats.collisions).toBe(0);
  });
});

describe('cleanup tools', () => {
  it('laser ablates a satellite velocity and drains the shared battery', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    const target = makeBody('t', [r, 0, 0], [0, v, 0], { type: 'SATELLITE' });
    const station = makeBody('laser-station', [EARTH_RADIUS + 620, 0, 0], [0, 7.6, 0], { type: 'SATELLITE', radius: 5 });
    addBody(eng, target);
    addBody(eng, station);
    eng.power.battery = 500;
    eng.stats.score = 500;

    const before = Math.sqrt(target.vel.x ** 2 + target.vel.y ** 2 + target.vel.z ** 2);
    const res = eng.deployLaser('t');

    expect(res.ok).toBe(true);
    const after = Math.sqrt(target.vel.x ** 2 + target.vel.y ** 2 + target.vel.z ** 2);
    expect(after).toBeLessThan(before);
    expect(eng.power.battery).toBeCloseTo(500 - 40, 6);
    expect(eng.stats.energyUsed).toBe(40);
    expect(eng.stats.laserShots).toBe(1);
    expect(eng.beams.length).toBe(1);
    expect(target.removed).not.toBe(true);
  });

  it('laser vaporizes debris fragments instantly', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    const target = makeBody('t', [r, 0, 0], [0, v, 0]);
    const station = makeBody('laser-station', [EARTH_RADIUS + 620, 0, 0], [0, 7.6, 0], { type: 'SATELLITE', radius: 5 });
    addBody(eng, target);
    addBody(eng, station);
    eng.power.battery = 500;
    eng.stats.score = 500;

    const res = eng.deployLaser('t');

    expect(res.ok).toBe(true);
    expect(target.removed).toBe(true);
    expect(eng.stats.removals).toBe(1);
    expect(eng.stats.score).toBe(510);
    expect(eng.stats.laserShots).toBe(1);
  });

  it('refuses to target the protected laser array', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const station = makeBody('laser-station', [EARTH_RADIUS + 620, 0, 0], [0, 7.6, 0], { type: 'SATELLITE', radius: 5, protected: true });
    addBody(eng, station);
    eng.power.battery = 500;
    eng.stats.score = 500;

    const res = eng.deployLaser('laser-station');
    expect(res.ok).toBe(false);
    expect(eng.stats.laserShots).toBe(0);
  });

  it('keeps the laser array through collisions and reentry', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const station = makeBody('laser-station', [EARTH_RADIUS + 620, 0, 0], [0, 7.5, 0], { type: 'SATELLITE', radius: 5, protected: true });
    const debris = makeBody('d', [EARTH_RADIUS + 620, 1, 0], [0, -7.5, 0]);
    addBody(eng, station);
    addBody(eng, debris);

    for (let i = 0; i < 10; i++) eng.tick();

    expect(station.removed).not.toBe(true);
    expect(debris.removed).toBe(true);

    station.pos.x = 0;
    station.pos.y = EARTH_RADIUS + 60;
    station.pos.z = 0;
    station.vel.x = 0;
    station.vel.y = 0;
    station.vel.z = 0;
    eng.tick();
    expect(station.removed).not.toBe(true);
  });

  it('rejects laser shots when the battery is too low', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    const target = makeBody('t', [r, 0, 0], [0, v, 0]);
    const station = makeBody('laser-station', [EARTH_RADIUS + 620, 0, 0], [0, 7.6, 0], { type: 'SATELLITE', radius: 5 });
    addBody(eng, target);
    addBody(eng, station);
    eng.power.battery = 30;
    eng.stats.score = 500;

    const res = eng.deployLaser('t');
    expect(res.ok).toBe(false);
    expect(eng.beams.length).toBe(0);
  });

  it('drag sail only works in LEO and multiplies drag', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const leo = makeBody('leo', [r, 0, 0], [0, 7.6, 0], { dragBase: 4e-7 });
    const geo = makeBody('geo', [EARTH_RADIUS + 35786, 0, 0], [0, 3.07, 0], { dragBase: 4e-7 });
    addBody(eng, leo);
    addBody(eng, geo);
    eng.stats.score = 500;

    expect(eng.deploySail('leo').ok).toBe(true);
    expect(leo.sail).toBe(true);
    expect(leo.dragBase).toBeCloseTo(4e-7 * 60, 12);

    const res = eng.deploySail('geo');
    expect(res.ok).toBe(false);
    expect(geo.sail).toBe(false);
  });

  it('ion tug docks, tows, and deorbits its target', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    const target = makeBody('t', [r, 0, 0], [0, v, 0], { radius: 1, dragBase: 0 });
    addBody(eng, target);

    const res = eng.deployTug('t');
    expect(res.ok).toBe(true);
    expect(eng.tugs.length).toBe(1);

    let docked = false;
    for (let i = 0; i < 5000; i++) {
      eng.tick();
      if (target.toolTarget) {
        docked = true;
        break;
      }
    }
    expect(docked).toBe(true);
  });
});

describe('tool unlocks', () => {
  it('starts with only the ion tug available', () => {
    const eng = new SimEngine();
    const unlock = (t: ToolType) =>
      eng.tools.find((x) => x.type === t)?.unlocked ?? false;
    expect(unlock('ION_TUG')).toBe(true);
    expect(unlock('LASER')).toBe(false);
    expect(unlock('DRAG_SAIL')).toBe(false);
    expect(unlock('MAGNETIC_SWEEP')).toBe(false);
    expect(unlock('NET')).toBe(false);
    expect(unlock('KINETIC')).toBe(false);
  });

  it('refuses to deploy a locked tool and explains the threshold', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('t', [r, 0, 0], [0, v, 0]));
    addBody(eng, makeBody('laser-station', [EARTH_RADIUS + 620, 0, 0], [0, 7.6, 0], { type: 'SATELLITE', radius: 5 }));

    const res = eng.deployLaser('t');
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('locked');
    expect(eng.stats.laserShots).toBe(0);
  });

  it('deploy gates read the live score, and ticking marks the tool unlocked', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('t', [r, 0, 0], [0, v, 0]));
    addBody(eng, makeBody('laser-station', [EARTH_RADIUS + 620, 0, 0], [0, 7.6, 0], { type: 'SATELLITE', radius: 5 }));
    const laser = eng.tools.find((x) => x.type === 'LASER')!;

    eng.stats.score = 100;
    expect(eng.deployLaser('t').ok).toBe(true);
    expect(laser.unlocked).toBe(false);

    eng.tick();
    expect(laser.unlocked).toBe(true);
    expect(eng.events.some((e) => e.kind === 'TOOL_UNLOCKED')).toBe(true);
  });

  it('unlocks stay sticky even if score later drops', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const laser = eng.tools.find((x) => x.type === 'LASER')!;
    eng.stats.score = 500;
    eng.tick();
    expect(laser.unlocked).toBe(true);
    eng.stats.score = -50;
    eng.tick();
    expect(laser.unlocked).toBe(true);
  });
});

describe('magnetic sweep', () => {
  it('marks nearby debris as cleanup targets, pulls them down, and drains battery', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 500;
    eng.power.panelAngle = 0; // normal ~ (1, 0, 0)
    eng.power.sunAngle = Math.PI; // sun anti-aligned → no solar charging
    const r = EARTH_RADIUS + 600;
    const v = Math.sqrt(398600.4418 / r);
    const anchor = makeBody('anchor', [r, 0, 0], [0, v, 0], { type: 'SATELLITE', radius: 1 });
    const debris = makeBody('d', [r + 60, 0, 0], [0, v, 0], { radius: 1 });
    addBody(eng, anchor);
    addBody(eng, debris);
    eng.power.battery = BATTERY_MAX;
    eng.stats.battery = BATTERY_MAX;
    const before = eng.power.battery;

    expect(eng.deploySweep('anchor').ok).toBe(true);
    expect(eng.sweeps.length).toBe(1);

    const startAlt = Math.sqrt(debris.pos.x ** 2 + debris.pos.y ** 2 + debris.pos.z ** 2);
    let marked = false;
    for (let i = 0; i < 60 && eng.sweeps.length > 0; i++) {
      eng.tick();
      if (debris.toolTarget) marked = true;
    }
    expect(marked).toBe(true);
    expect(eng.sweeps.length).toBe(0);
    expect(eng.tools.find((x) => x.type === 'MAGNETIC_SWEEP')?.status).toBe('COOLDOWN');
    expect(eng.power.battery).toBeLessThan(before - 100);
    const endAlt = Math.sqrt(debris.pos.x ** 2 + debris.pos.y ** 2 + debris.pos.z ** 2);
    expect(endAlt).toBeLessThan(startAlt);
  });

  it('refuses a second sweep while one is active', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 500;
    const r = EARTH_RADIUS + 600;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('a', [r, 0, 0], [0, v, 0], { type: 'SATELLITE', radius: 1 }));
    addBody(eng, makeBody('b', [r + 10, 0, 0], [0, v, 0], { type: 'SATELLITE', radius: 1 }));

    expect(eng.deploySweep('a').ok).toBe(true);
    const second = eng.deploySweep('b');
    expect(second.ok).toBe(false);
    expect(second.reason).toContain('already active');
  });
});

describe('net launcher', () => {
  it('captures every debris fragment within range and scores', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 500;
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    const anchor = makeBody('anchor', [r, 0, 0], [0, v, 0], { type: 'SATELLITE', radius: 1 });
    addBody(eng, anchor);
    for (let i = 0; i < 4; i++) {
      addBody(eng, makeBody(`d${i}`, [r + i * 5, 0, 0], [0, v, 0], { radius: 1 }));
    }

    const res = eng.deployNet('anchor');
    expect(res.ok).toBe(true);
    expect(eng.stats.removals).toBe(4);
    expect(eng.stats.score).toBe(540);
    expect(eng.bodies.filter((b) => !b.removed && b.type === 'DEBRIS').length).toBe(0);
    expect(eng.power.battery).toBeCloseTo(800 - 60, 6);
  });

  it('leaves debris outside the net radius untouched', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 500;
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('anchor', [r, 0, 0], [0, v, 0], { type: 'SATELLITE', radius: 1 }));
    addBody(eng, makeBody('far', [r + 2000, 0, 0], [0, v, 0], { radius: 1 }));

    expect(eng.deployNet('anchor').ok).toBe(true);
    expect(eng.stats.removals).toBe(0);
    expect(eng.bodies.find((b) => b.id === 'far')?.removed).not.toBe(true);
  });
});

describe('kinetic rod', () => {
  it('shatters a satellite into fast-decaying fragments and scores', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 500;
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    const sat = makeBody('sat', [r, 0, 0], [0, v, 0], { type: 'SATELLITE', mass: 2 });
    addBody(eng, sat);

    const res = eng.deployKinetic('sat');
    expect(res.ok).toBe(true);
    expect(sat.removed).toBe(true);
    expect(eng.stats.removals).toBe(1);
    expect(eng.stats.score).toBe(510);
    const frags = eng.bodies.filter((b) => !b.removed && b.type === 'DEBRIS');
    expect(frags.length).toBe(3);
    expect(frags.every((f) => f.toolTarget)).toBe(true);
    expect(eng.power.battery).toBeCloseTo(800 - 50, 6);
  });

  it('refuses debris targets', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 500;
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('d', [r, 0, 0], [0, v, 0], { radius: 1 }));

    const res = eng.deployKinetic('d');
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('large objects');
  });
});
