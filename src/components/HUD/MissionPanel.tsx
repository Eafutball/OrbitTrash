import { useSimStore } from '../../store/simulationStore';
import { useSimSnapshot } from '../../hooks/useSimSnapshot';
import { formatNumber, formatSimTime } from '../../utils/math';

export function MissionPanel() {
  const { mission, stats } = useSimSnapshot(200);
  const reset = useSimStore((s) => s.reset);

  if (mission.status === 'ACTIVE') return null;

  const success = mission.status === 'SUCCESS';
  const heading = success ? 'Mission Complete' : 'Mission Failed';
  const sub = success
    ? 'You stabilized the orbital environment.'
    : mission.reason ?? 'The simulation ended.';

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div className="glass-panel animate-fadeUp w-[420px] max-w-[92vw] rounded-2xl p-6 text-center">
        <div
          className={`mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full text-3xl ${
            success ? 'border-2 border-orbit-green/60 text-orbit-green' : 'border-2 border-orbit-red/60 text-orbit-red'
          }`}
          aria-hidden
        >
          {success ? '✓' : '✕'}
        </div>
        <h2
          className={`text-2xl font-bold ${
            success ? 'text-orbit-green' : 'text-orbit-red'
          }`}
        >
          {heading}
        </h2>
        <p className="mt-1 text-sm text-slate-300">{sub}</p>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-black/30 px-2 py-2">
            <div className="font-mono text-lg font-bold text-white">
              {formatNumber(stats.score)}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Score</div>
          </div>
          <div className="rounded-lg bg-black/30 px-2 py-2">
            <div className="font-mono text-lg font-bold text-orbit-orange">
              {formatNumber(stats.debrisCount)}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Debris left</div>
          </div>
          <div className="rounded-lg bg-black/30 px-2 py-2">
            <div className="font-mono text-lg font-bold text-orbit-cyan">
              {formatNumber(stats.removals)}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Removed</div>
          </div>
          <div className="rounded-lg bg-black/30 px-2 py-2">
            <div className="font-mono text-lg font-bold text-orbit-red">
              {formatNumber(stats.collisions)}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Collisions</div>
          </div>
          <div className="rounded-lg bg-black/30 px-2 py-2">
            <div className="font-mono text-lg font-bold text-white">
              {formatSimTime(stats.elapsed)}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Sim time</div>
          </div>
          <div className="rounded-lg bg-black/30 px-2 py-2">
            <div className="font-mono text-lg font-bold text-orbit-amber">
              {formatNumber(stats.storms)}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Solar storms</div>
          </div>
          <div className="rounded-lg bg-black/30 px-2 py-2">
            <div className="font-mono text-lg font-bold text-orbit-cyan">
              {formatNumber(stats.energyUsed)}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Energy used</div>
          </div>
        </div>

        <button
          type="button"
          onClick={reset}
          className="mt-6 rounded-lg border border-orbit-cyan/60 bg-orbit-cyan/10 px-6 py-2.5 text-sm font-bold text-orbit-cyan transition-colors hover:bg-orbit-cyan/20"
        >
          Run a new mission
        </button>
      </div>
    </div>
  );
}
