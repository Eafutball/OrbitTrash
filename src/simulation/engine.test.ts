import { describe, it, expect } from 'vitest';
import { SimEngine, EARTH_RADIUS, BATTERY_MAX, ARM_COOLDOWN_LEVELS } from './engine';
import type { SimBody, ToolType } from '../types';

function clearBodies(eng: SimEngine): void {
  eng.bodies.length = 0;
  eng.bodyIndex.clear();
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
  it('robotic arm captures and removes any object instantly', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    const target = makeBody('t', [r, 0, 0], [0, v, 0], { type: 'SATELLITE' });
    addBody(eng, target);
    eng.power.battery = 500;
    eng.stats.score = 500;

    const res = eng.deployArm('t');

    expect(res.ok).toBe(true);
    expect(target.removed).toBe(true);
    expect(eng.stats.removals).toBe(1);
    expect(eng.stats.score).toBe(510);
    expect(eng.stats.captures).toBe(1);
    expect(eng.beams.length).toBe(1);
    expect(eng.power.battery).toBeCloseTo(500 - 40, 6);
    expect(eng.stats.energyUsed).toBe(40);
  });

  it('robotic arm captures debris fragments instantly', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    const target = makeBody('t', [r, 0, 0], [0, v, 0]);
    addBody(eng, target);
    eng.power.battery = 500;
    eng.stats.score = 500;

    const res = eng.deployArm('t');

    expect(res.ok).toBe(true);
    expect(target.removed).toBe(true);
    expect(eng.stats.removals).toBe(1);
    expect(eng.stats.score).toBe(510);
    expect(eng.stats.captures).toBe(1);
  });

  it('refuses to capture the protected cleanup station', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const station = makeBody('laser-station', [EARTH_RADIUS + 620, 0, 0], [0, 7.6, 0], { type: 'SATELLITE', radius: 5, protected: true });
    addBody(eng, station);
    eng.power.battery = 500;
    eng.stats.score = 500;

    const res = eng.deployArm('laser-station');
    expect(res.ok).toBe(false);
    expect(eng.stats.captures).toBe(0);
  });

  it('keeps the cleanup station through collisions and reentry', () => {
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

  it('rejects arm captures when the battery is too low', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    const target = makeBody('t', [r, 0, 0], [0, v, 0]);
    addBody(eng, target);
    eng.power.battery = 30;
    eng.stats.score = 500;

    const res = eng.deployArm('t');
    expect(res.ok).toBe(false);
    expect(eng.beams.length).toBe(0);
  });

  it('fragment collector removes a single debris fragment cheaply', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    const target = makeBody('t', [r, 0, 0], [0, v, 0]);
    addBody(eng, target);
    eng.power.battery = 100;

    const res = eng.deployCollector('t');

    expect(res.ok).toBe(true);
    expect(target.removed).toBe(true);
    expect(eng.stats.removals).toBe(1);
    expect(eng.stats.score).toBe(10);
    expect(eng.power.battery).toBeCloseTo(95, 6);
    expect(eng.tools.find((x) => x.type === 'FRAGMENT_COLLECTOR')?.status).toBe('COOLDOWN');
  });

  it('fragment collector refuses non-debris targets', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('s', [r, 0, 0], [0, v, 0], { type: 'SATELLITE' }));

    const res = eng.deployCollector('s');
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('small debris');
  });
});

describe('tool unlocks', () => {
  it('starts with only the fragment collector available', () => {
    const eng = new SimEngine();
    const unlock = (t: ToolType) =>
      eng.tools.find((x) => x.type === t)?.unlocked ?? false;
    expect(unlock('FRAGMENT_COLLECTOR')).toBe(true);
    expect(unlock('ROBOTIC_ARM')).toBe(false);
    expect(unlock('MAGNETIC_SWEEP')).toBe(false);
    expect(unlock('NET')).toBe(false);
    expect(unlock('HARPOON')).toBe(false);
    expect(unlock('CLEANUP_DRONE')).toBe(false);
  });

  it('refuses to deploy a locked tool and explains the threshold', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('t', [r, 0, 0], [0, v, 0]));
    eng.stats.score = 10;

    const res = eng.deployArm('t');
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('locked');
    expect(eng.stats.captures).toBe(0);
  });

  it('deploy gates read the live score, and ticking marks the tool unlocked', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const r = EARTH_RADIUS + 400;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('t', [r, 0, 0], [0, v, 0]));
    const net = eng.tools.find((x) => x.type === 'NET')!;

    eng.stats.score = 150;
    expect(eng.deployNet('t').ok).toBe(true);
    expect(net.unlocked).toBe(false);

    eng.tick();
    expect(net.unlocked).toBe(true);
    expect(eng.events.some((e) => e.kind === 'TOOL_UNLOCKED' && e.meta === 'NET')).toBe(true);
  });

  it('unlocks stay sticky even if score later drops', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const arm = eng.tools.find((x) => x.type === 'ROBOTIC_ARM')!;
    eng.stats.score = 500;
    eng.tick();
    expect(arm.unlocked).toBe(true);
    eng.stats.score = -50;
    eng.tick();
    expect(arm.unlocked).toBe(true);
  });
});

describe('tool upgrades', () => {
  it('levels tools up when score crosses thresholds and emits an event', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const arm = eng.tools.find((x) => x.type === 'ROBOTIC_ARM')!;
    eng.stats.score = 300;
    eng.tick();
    expect(arm.level).toBe(2);
    expect(
      eng.events.some((e) => e.kind === 'TOOL_UPGRADED' && e.meta === 'ROBOTIC_ARM'),
    ).toBe(true);
  });

  it('caps tool level at maxLevel', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    const arm = eng.tools.find((x) => x.type === 'ROBOTIC_ARM')!;
    eng.stats.score = 5000;
    eng.tick();
    expect(arm.level).toBe(arm.maxLevel);
  });

  it('applies level-based cooldown to the robotic arm', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 5000;
    eng.tick();
    const arm = eng.tools.find((x) => x.type === 'ROBOTIC_ARM')!;
    expect(arm.cooldown).toBe(ARM_COOLDOWN_LEVELS[arm.level - 1]);
  });
});

describe('magnetic sweep', () => {
  it('instantly removes nearby debris, drains battery, and scores', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 500;
    eng.power.battery = BATTERY_MAX;
    eng.stats.battery = BATTERY_MAX;
    const r = EARTH_RADIUS + 600;
    const v = Math.sqrt(398600.4418 / r);
    const anchor = makeBody('anchor', [r, 0, 0], [0, v, 0], { type: 'SATELLITE', radius: 1 });
    const debris = makeBody('d', [r + 60, 0, 0], [0, v, 0], { radius: 1 });
    addBody(eng, anchor);
    addBody(eng, debris);
    const before = eng.power.battery;

    const res = eng.deploySweep('anchor');
    expect(res.ok).toBe(true);
    expect(debris.removed).toBe(true);
    expect(eng.stats.removals).toBe(1);
    expect(eng.stats.score).toBe(510);
    expect(eng.tools.find((x) => x.type === 'MAGNETIC_SWEEP')?.status).toBe('COOLDOWN');
    expect(eng.power.battery).toBeLessThan(before);
    expect(eng.stats.energyUsed).toBeGreaterThan(0);
  });

  it('leaves debris outside the sweep radius untouched', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 500;
    const r = EARTH_RADIUS + 600;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('a', [r, 0, 0], [0, v, 0], { type: 'SATELLITE', radius: 1 }));
    addBody(eng, makeBody('far', [r + 5000, 0, 0], [0, v, 0], { radius: 1 }));

    expect(eng.deploySweep('a').ok).toBe(true);
    expect(eng.stats.removals).toBe(0);
    expect(eng.bodies.find((b) => b.id === 'far')?.removed).not.toBe(true);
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
    expect(eng.power.battery).toBeCloseTo(800 - 50, 6);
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

describe('harpoon tether', () => {
  it('removes a satellite instantly and scores', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 500;
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    const sat = makeBody('sat', [r, 0, 0], [0, v, 0], { type: 'SATELLITE', radius: 1 });
    addBody(eng, sat);
    eng.power.battery = 800;

    const res = eng.deployHarpoon('sat');
    expect(res.ok).toBe(true);
    expect(sat.removed).toBe(true);
    expect(eng.stats.removals).toBe(1);
    expect(eng.stats.score).toBe(510);
    expect(eng.power.battery).toBeCloseTo(800 - 60, 6);
    expect(eng.beams.length).toBe(1);
  });

  it('refuses small debris targets', () => {
    const eng = new SimEngine();
    clearBodies(eng);
    eng.stats.score = 500;
    const r = EARTH_RADIUS + 500;
    const v = Math.sqrt(398600.4418 / r);
    addBody(eng, makeBody('d', [r, 0, 0], [0, v, 0], { radius: 1 }));

    const res = eng.deployHarpoon('d');
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('large objects');
  });
});
