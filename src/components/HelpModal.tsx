import { useSimStore } from '../store/simulationStore';
import { simEngine } from '../store/simulationStore';

const TOOL_DETAILS = [
  {
    name: 'Fragment Collector',
    key: '1',
    color: '#35d0ff',
    unlockAt: 0,
    desc: 'Instantly captures and removes a single small debris fragment. Cheap (5 battery) and fast to reuse — the everyday workhorse for picking shrapnel off active orbits.',
    real: 'Mirrors missions like ESA ClearSpace-1: a robotic chaser grabs a single piece of debris and drags it into the atmosphere.',
    upgrades: 'Lv 2 @ 150 pts — 2.5s cooldown · Lv 3 @ 450 pts — 2s cooldown',
  },
  {
    name: 'Robotic Arm',
    key: '2',
    color: '#39ffa0',
    unlockAt: 30,
    desc: 'Precision capture from the OrbitTrash Cleanup Station: the arm reaches out, grabs any single object — fragment, satellite, or derelict — and removes it instantly. Surgical, but needs battery and time to retract between grabs.',
    real: 'Robot-arm capture is the workhorse of planned ADR: grapple the object, then tumble it into the atmosphere (e.g. Astroscale and ClearSpace concepts).',
    upgrades: 'Lv 2 @ 250 pts — 30 battery, 6s cooldown · Lv 3 @ 500 pts — 20 battery, 4s cooldown',
  },
  {
    name: 'Magnetic Sweep',
    key: '3',
    color: '#b18cff',
    unlockAt: 60,
    desc: 'An EM pulse anchored to any object that instantly removes every small debris fragment within a wide radius. The fastest way to clear a shrapnel cloud — save it for busy orbits.',
    real: 'Electrodynamic tethers and magnetic plasma sweeps have been proposed to steer conductive debris without contact.',
    upgrades: 'Lv 2 @ 350 pts — 1100 km radius · Lv 3 @ 600 pts — 1300 km radius, 35 battery',
  },
  {
    name: 'Capture Net',
    key: '4',
    color: '#35d0ff',
    unlockAt: 120,
    desc: 'Area capture: fires an expanding net that snares up to a dozen small debris fragments within a large radius and removes them instantly. Great coverage, capped by the net’s capacity.',
    real: 'ESA’s e.Deorbit and RemoveDEBRIS projects tested net capture of derelict spacecraft in orbit.',
    upgrades: 'Lv 2 @ 400 pts — snares 18 fragments · Lv 3 @ 650 pts — snares 24, 30 battery',
  },
  {
    name: 'Harpoon Tether',
    key: '5',
    color: '#ffb347',
    unlockAt: 200,
    desc: 'A tethered harpoon spears a single large satellite or derelict and hauls it out of orbit instantly. Built for big targets — use the robotic arm for small fragments.',
    real: 'ESA’s RemoveDEBRIS flight-tested a harpoon that can spear and reel in a full-sized derelict spacecraft.',
    upgrades: 'Lv 2 @ 550 pts — 20s cooldown · Lv 3 @ 850 pts — 15s cooldown',
  },
  {
    name: 'Cleanup Drone',
    key: '6',
    color: '#ff8ad4',
    unlockAt: 300,
    desc: 'Deploys a drone swarm that instantly removes every object within a huge radius. The ultimate cleaning tool — when a storm is raging, this turns extra drag into a mass cleanup.',
    real: 'Multi-robot ADR swarms (like the planned REACCH mission) would sweep entire debris belts autonomously.',
    upgrades: 'Lv 2 @ 750 pts — 2500 km radius · Lv 3 @ 1100 pts — 3000 km radius, 60 battery',
  },
];

export function HelpModal() {
  const helpOpen = useSimStore((s) => s.helpOpen);
  const setHelpOpen = useSimStore((s) => s.setHelpOpen);
  const reducedMotion = useSimStore((s) => s.reducedMotion);
  const toggleReducedMotion = useSimStore((s) => s.toggleReducedMotion);
  const records = useSimStore((s) => s.records);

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
          Research tree — unlock tools, then upgrade them
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">
          You start with the fragment collector. Every object you clean up earns
          points, and score milestones do two things: they unlock more cleaning
          technology (robotic arm, magnetic sweep, capture net, harpoon tether,
          cleanup drone) and they automatically <em>upgrade</em> every tool
          already in your hands — bigger nets, wider sweeps, lower battery costs,
          shorter cooldowns. Unlocks are permanent for the mission, so momentum
          pays off twice — clean faster to unlock and upgrade faster.
        </p>

        <h3 className="mt-4 text-xs font-bold uppercase tracking-widest text-orbit-cyan">
          Power &amp; space weather
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">
          Your tools run on a shared battery charged by sun-facing solar panels —
          charging waxes and wanes as the panels rotate. Every cleaning action
          costs battery: the fragment collector is nearly free, while the
          robotic arm, sweep, net, harpoon, and drone are bigger draws. Solar
          storms randomly expand the upper atmosphere, multiplying LEO drag
          (great for deorbiting!) while dimming your panels — an opportunity in
          disguise.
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
              {tool.upgrades && (
                <p className="mt-1 text-[11px] font-semibold leading-snug text-orbit-cyan">
                  {tool.upgrades}
                </p>
              )}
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

        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-orbit-edge pt-3 text-xs text-slate-300">
          <div>
            <span className="text-slate-500">Best score: </span>
            <span className="font-mono text-orbit-green">{records.bestScore.toLocaleString('en-US')}</span>
          </div>
          <div>
            <span className="text-slate-500">Best removals: </span>
            <span className="font-mono text-orbit-orange">{records.bestRemovals.toLocaleString('en-US')}</span>
          </div>
          <div>
            <span className="text-slate-500">Missions: </span>
            <span className="font-mono text-white">{records.missionsWon}/{records.missionsPlayed} won</span>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between border-t border-orbit-edge pt-3">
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
