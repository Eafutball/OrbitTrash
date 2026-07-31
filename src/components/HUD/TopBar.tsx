import { useSimStore } from '../../store/simulationStore';
import { useSimSnapshot } from '../../hooks/useSimSnapshot';
import { formatNumber, formatSimTime } from '../../utils/math';

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="flex flex-col items-center px-3 py-1 min-w-[64px]">
      <span
        className="text-[11px] uppercase tracking-wider text-slate-400"
        style={accent ? { color: accent } : undefined}
      >
        {label}
      </span>
      <span className="font-mono text-lg font-semibold leading-tight text-white hud-text-shadow">
        {value}
      </span>
    </div>
  );
}

export function TopBar() {
  const { stats, mission } = useSimSnapshot(250);
  const setHelpOpen = useSimStore((s) => s.setHelpOpen);
  const setEducational = useSimStore((s) => s.setEducational);
  const educational = useSimStore((s) => s.educational);
  const muted = useSimStore((s) => s.muted);
  const toggleMuted = useSimStore((s) => s.toggleMuted);
  const reset = useSimStore((s) => s.reset);

  const status = mission.status;
  const statusClass =
    status === 'SUCCESS'
      ? 'text-orbit-green border-orbit-green/40'
      : status === 'FAILED'
        ? 'text-orbit-red border-orbit-red/50'
        : 'text-orbit-cyan border-orbit-cyan/40';

  const batteryPct = stats.batteryMax > 0 ? (stats.battery / stats.batteryMax) * 100 : 0;
  const batteryColor =
    batteryPct > 50 ? 'bg-orbit-green' : batteryPct > 15 ? 'bg-orbit-amber' : 'bg-orbit-red';
  const charging = stats.chargeRate > 0.01;

  return (
    <div className="glass-panel pointer-events-auto flex items-center justify-between gap-2 rounded-xl px-3 py-1.5">
      <div className="flex items-center gap-3">
        <div className="flex flex-col leading-none">
          <span className="text-base font-bold tracking-tight text-white">
            Orbit<span className="text-orbit-cyan">Trash</span>
          </span>
          <span className="text-[10px] uppercase tracking-widest text-slate-400">
            Debris &amp; Deorbit Simulator
          </span>
        </div>
        <div className="h-8 w-px bg-orbit-edge" />
        <div className="hidden lg:flex divide-x divide-orbit-edge">
          <Stat label="Debris" value={formatNumber(stats.debrisCount)} accent="#ff7a3d" />
          <Stat label="Active Sats" value={formatNumber(stats.activeSatellites)} accent="#39ffa0" />
          <Stat label="Derelict" value={formatNumber(stats.inactiveSatellites)} accent="#ffb347" />
          <Stat label="Collisions" value={formatNumber(stats.collisions)} accent="#ff4d5e" />
          <Stat label="Removed" value={formatNumber(stats.removals)} accent="#35d0ff" />
          <Stat label="Score" value={formatNumber(stats.score)} accent="#b18cff" />
        </div>
      </div>

      <div className="flex items-center gap-2">
        {stats.stormActive && (
          <span className="storm-pulse flex items-center gap-1 rounded-md border border-orbit-amber/60 bg-orbit-amber/10 px-2 py-1 font-mono text-[11px] font-bold text-orbit-amber">
            <span aria-hidden>☀</span>
            STORM {formatSimTime(stats.stormTimeLeft)}
          </span>
        )}
        <div
          className="hidden sm:flex flex-col gap-0.5"
          role="meter"
          aria-label="Battery"
          aria-valuenow={Math.round(batteryPct)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="flex items-center gap-1">
            <span className="text-[10px] uppercase tracking-wider text-slate-400">Battery</span>
            <span className={`font-mono text-[11px] ${charging ? 'text-orbit-green' : 'text-slate-300'}`}>
              {Math.round(batteryPct)}%
            </span>
          </div>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-700/60">
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${batteryColor}`}
              style={{ width: `${batteryPct}%` }}
            />
          </div>
        </div>
        <span
          className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-bold tracking-wider ${statusClass}`}
        >
          {status}
        </span>
        <span className="hidden md:block font-mono text-[11px] text-slate-300">
          T+{formatSimTime(stats.elapsed)}
        </span>
        <button
          type="button"
          onClick={toggleMuted}
          aria-pressed={muted}
          aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
          title="Mute (M)"
          className="rounded-md border border-slate-600 px-2 py-1 text-[11px] text-slate-300 transition-colors hover:text-white"
        >
          {muted ? '🔇' : '🔊'}
        </button>
        <button
          type="button"
          onClick={() => setEducational(!educational)}
          aria-pressed={educational}
          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            educational
              ? 'border-orbit-cyan/50 text-orbit-cyan'
              : 'border-slate-600 text-slate-400 hover:text-white'
          }`}
        >
          {educational ? 'Education On' : 'Education Off'}
        </button>
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="rounded-md border border-slate-600 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition-colors hover:border-orbit-cyan/50 hover:text-white"
          aria-label="Open help and instructions"
        >
          ?
        </button>
        <button
          type="button"
          onClick={reset}
          className="rounded-md border border-orbit-red/50 px-2.5 py-1 text-[11px] font-semibold text-orbit-red transition-colors hover:bg-orbit-red/10"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
