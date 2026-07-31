import { useSimStore } from '../../store/simulationStore';
import { useSimSnapshot } from '../../hooks/useSimSnapshot';
import { formatSimTime } from '../../utils/math';

const SPEEDS = [1, 5, 20];

export function TimeControls() {
  const paused = useSimStore((s) => s.paused);
  const speed = useSimStore((s) => s.speed);
  const togglePause = useSimStore((s) => s.togglePause);
  const setSpeed = useSimStore((s) => s.setSpeed);
  const { stats, mission } = useSimSnapshot(250);

  const remaining = Math.max(0, mission.deadline - stats.elapsed);
  const progress = Math.min(1, stats.elapsed / mission.deadline);

  return (
    <div className="glass-panel pointer-events-auto flex flex-col gap-1.5 rounded-xl px-3 py-2 w-[300px]">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={togglePause}
          aria-label={paused ? 'Resume simulation' : 'Pause simulation'}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-orbit-cyan/50 bg-orbit-cyan/10 text-orbit-cyan transition-colors hover:bg-orbit-cyan/20"
        >
          {paused ? '▶' : '⏸'}
        </button>
        <div
          className="flex rounded-lg border border-slate-700 overflow-hidden"
          role="group"
          aria-label="Simulation speed"
        >
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              aria-pressed={speed === s}
              className={`px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                speed === s
                  ? 'bg-orbit-cyan/20 text-orbit-cyan'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              ×{s}
            </button>
          ))}
        </div>
        <div className="flex flex-col items-end leading-none">
          <span className="font-mono text-sm text-white hud-text-shadow">
            {formatSimTime(stats.elapsed)}
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            {formatSimTime(remaining)} left
          </span>
        </div>
      </div>
      <div
        className="h-1 w-full overflow-hidden rounded-full bg-slate-700/60"
        role="progressbar"
        aria-label="Mission time progress"
        aria-valuenow={Math.round(progress * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-orbit-cyan transition-[width] duration-200"
          style={{ width: `${progress * 100}%` }}
        />
      </div>
    </div>
  );
}
