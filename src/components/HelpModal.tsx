import { useSimStore } from '../store/simulationStore';
import { simEngine } from '../store/simulationStore';

const TOOL_DETAILS = [
  {
    name: 'Ion Tug',
    key: '1',
    color: '#35d0ff',
    unlockAt: 0,
    desc: 'Docks with a single object and tows it into a decaying orbit. Fuel-limited and mass-sensitive: light fragments fall fast, heavy derelicts drain propellant. Consumes battery while thrusting.',
    real: 'Inspired by missions like Astroscale ELSA-d and ESA CleanSpace: robotic tugs that grab dead satellites and drag them down.',
  },
  {
    name: 'Laser Ablation',
    key: '2',
    color: '#ff4d5e',
    unlockAt: 30,
    desc: 'Fires a focused beam from the OrbitTrash Laser Array, instantly vaporizing small debris fragments and ablating larger satellites toward reentry. Fast and remote, but each shot costs 40 battery units. The array is indestructible — it never breaks.',
    real: 'NASA/ESA have studied ground- and space-based lasers that ablate material to change a fragment’s orbit without physical contact.',
  },
  {
    name: 'Drag Sail',
    key: '3',
    color: '#b8d8ff',
    unlockAt: 60,
    desc: 'Unfurls a large sail that catches residual atmosphere in LEO, sharply accelerating orbital decay. Costs battery, single-use per object, LEO only.',
    real: 'Demonstrated by NanoSail-D and missions like the RemoveDEBRIS sail: passive drag can deorbit small payloads in months instead of decades.',
  },
  {
    name: 'Magnetic Sweep',
    key: '4',
    color: '#b18cff',
    unlockAt: 120,
    desc: 'An area-effect field anchored to any object that drags every debris fragment within a wide radius (900 km) down toward reentry while active. Drains battery continuously, so keep the panels in sunlight.',
    real: 'Electrodynamic tethers and magnetic plasma sweeps have been proposed to steer conductive debris without contact.',
  },
  {
    name: 'Net Launcher',
    key: '5',
    color: '#39ffa0',
    unlockAt: 200,
    desc: 'Area capture: fires an expanding net that snares every small debris fragment within a large radius (700 km) and burns them up on the spot. Costs 60 battery per shot.',
    real: 'ESA’s e.Deorbit and RemoveDEBRIS projects tested net capture of derelict spacecraft in orbit.',
  },
  {
    name: 'Kinetic Rod',
    key: '6',
    color: '#ffb347',
    unlockAt: 300,
    desc: 'Smash a satellite or derelict with an orbital kinetic rod. Shatters it into a few fragments with boosted drag that decay fast, plus a small shockwave that nudges nearby debris. Costs 50 battery.',
    real: 'Kinetic energy impactors — “rods from god” — are the bluntest tool in the box, the same physics as anti-satellite weapons but aimed at cleaning up.',
  },
];

export function HelpModal() {
  const helpOpen = useSimStore((s) => s.helpOpen);
  const setHelpOpen = useSimStore((s) => s.setHelpOpen);
  const reducedMotion = useSimStore((s) => s.reducedMotion);
  const toggleReducedMotion = useSimStore((s) => s.toggleReducedMotion);

  if (!helpOpen) return null;

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Help and instructions"
      onClick={() => setHelpOpen(false)}
    >
      <div
        className="glass-panel animate-fadeUp max-h-[85vh] w-[560px] max-w-[92vw] overflow-y-auto rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white">
            Orbit<span className="text-orbit-cyan">Trash</span> — Mission Briefing
          </h2>
          <button
            type="button"
            onClick={() => setHelpOpen(false)}
            aria-label="Close"
            className="rounded-md border border-slate-600 px-2 py-0.5 text-slate-300 hover:text-white"
          >
            Esc
          </button>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          Space is filling with dead satellites and shrapnel. One collision creates
          thousands of new fragments — and each new fragment raises the odds of the
          next collision. Your job: deploy cleanup tools, deorbit debris, and stop
          Kessler Syndrome before the environment becomes unusable.
        </p>

        <h3 className="mt-4 text-xs font-bold uppercase tracking-widest text-orbit-amber">
          Research tree — unlock tools with score
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">
          You start with the ion tug. Every object you deorbit earns points, and
          reaching score milestones unlocks more capable technology: the laser,
          drag sail, and then the area-based magnetic sweep, net launcher, and
          kinetic rod. Unlocks are permanent for the mission, so momentum pays off
          twice — clean faster to unlock faster.
        </p>

        <h3 className="mt-4 text-xs font-bold uppercase tracking-widest text-orbit-cyan">
          Power, fuel &amp; space weather
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">
          Your tools run on a shared battery charged by sun-facing solar panels —
          charging waxes and wanes as the panels rotate. Laser shots cost 40,
          sails 30, nets 60, and the magnetic sweep and ion tug drain battery
          every second they run. The tug also burns <em>propellant</em>: towing
          heavy objects spends it fast. Solar storms randomly expand the upper
          atmosphere, multiplying LEO drag (great for deorbiting!) while dimming
          your panels — an opportunity in disguise.
        </p>

        <h3 className="mt-4 text-xs font-bold uppercase tracking-widest text-orbit-green">
          Cleanup technologies
        </h3>
        <div className="mt-2 flex flex-col gap-3">
          {TOOL_DETAILS.map((tool) => (
            <div key={tool.name} className="rounded-lg bg-black/30 p-3">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm" style={{ color: tool.color }}>
                  {tool.name}
                </span>
                <kbd className="rounded border border-slate-600 px-1 text-[10px] text-slate-400">
                  {tool.key}
                </kbd>
                <span className="rounded bg-slate-700/60 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                  {tool.unlockAt === 0 ? 'Start' : `Unlock ${tool.unlockAt} pts`}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{tool.desc}</p>
              <p className="mt-1 text-[11px] italic leading-snug text-slate-500">{tool.real}</p>
            </div>
          ))}
        </div>

        <h3 className="mt-4 text-xs font-bold uppercase tracking-widest text-orbit-cyan">
          Controls
        </h3>
        <ul className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-300">
          <li><kbd className="text-slate-400">Drag</kbd> — rotate view</li>
          <li><kbd className="text-slate-400">Scroll</kbd> — zoom</li>
          <li><kbd className="text-slate-400">1 – 6</kbd> — select tool</li>
          <li><kbd className="text-slate-400">Click</kbd> — inspect / deploy</li>
          <li><kbd className="text-slate-400">Space</kbd> — pause / resume</li>
          <li><kbd className="text-slate-400">M</kbd> — mute sounds</li>
          <li><kbd className="text-slate-400">Esc</kbd> — deselect / close</li>
          <li><kbd className="text-slate-400">H</kbd> — this panel</li>
          <li><kbd className="text-slate-400">Joystick</kbd> — camera (touch)</li>
        </ul>

        <div className="mt-4 flex items-center justify-between border-t border-orbit-edge pt-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={toggleReducedMotion}
              className="h-4 w-4 accent-orbit-cyan"
            />
            Reduced motion
          </label>
          <span className="text-[11px] text-slate-500">
            {simEngine.bodies.length} objects in orbit
          </span>
        </div>
      </div>
    </div>
  );
}
