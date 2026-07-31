import { SimEngine, BATTERY_MAX, TUG_FUEL_MAX } from './engine';

const eng = new SimEngine();
let maxBodies = 0;
let frames = 0;
let peakBattery = 0;
let minBattery = Infinity;
const realDt = 1 / 60;

for (let i = 0; i < 40000 && eng.mission.status === 'ACTIVE'; i++) {
  eng.speed = i % 3 === 0 ? 20 : i % 3 === 1 ? 5 : 1;
  eng.step(realDt);
  const alive = eng.bodies.filter((b) => !b.removed).length;
  maxBodies = Math.max(maxBodies, alive);
  peakBattery = Math.max(peakBattery, eng.power.battery);
  minBattery = Math.min(minBattery, eng.power.battery);
  frames++;
}

console.log('frames:', frames);
console.log('max alive bodies:', maxBodies);
console.log('mission:', eng.mission.status, eng.mission.reason ?? '');
console.log('battery:', minBattery.toFixed(1), '->', peakBattery.toFixed(1), '/', BATTERY_MAX);
console.log('storms seen:', eng.stats.storms, 'active at end:', eng.stats.stormActive);
console.log('tug fuel:', eng.stats.tugFuel.toFixed(1), '/', TUG_FUEL_MAX);
console.log('energy used:', eng.stats.energyUsed.toFixed(1));
console.log('stats:', JSON.stringify(eng.stats));
console.log('events:', eng.events.length);

if (eng.mission.status === 'ACTIVE') throw new Error('mission did not resolve in time');
if (minBattery < 0 || peakBattery > BATTERY_MAX + 1) {
  throw new Error('battery escaped its bounds');
}
if (eng.stats.storms < 1) throw new Error('expected at least one solar storm');
console.log('ENGINE SMOKE OK');
