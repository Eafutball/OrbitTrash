import type { ToolType } from '../../types';
import { useSimStore } from '../../store/simulationStore';
import { useSimSnapshot } from '../../hooks/useSimSnapshot';
import {
  LASER_SHOT_COST,
  SAIL_DEPLOY_COST,
  NET_COST,
  KINETIC_COST,
  SWEEP_POWER_DRAW,
} from '../../simulation/engine';

const TOOL_META: Record<
  ToolType,
  { key: string; color: string; icon: string; short: string }
> = {
  ION_TUG: {
    key: '1',
    color: '#35d0ff',
    icon: '⚡',
    short: 'Tug',
  },
  LASER: {
    key: '2',
    color: '#ff4d5e',
    icon: '◎',
    short: 'Laser',
  },
  DRAG_SAIL: {
    key: '3',
    color: '#b8d8ff',
    icon: '◇',
    short: 'Sail',
  },
  MAGNETIC_SWEEP: {
    key: '4',
    color: '#b18cff',
    icon: '◉',
    short: 'Sweep',
  },
  NET: {
    key: '5',
    color: '#39ffa0',
    icon: '◍',
    short: 'Net',
  },
  KINETIC: {
    key: '6',
    color: '#ffb347',
    icon: '▮',
    short: 'Kinetic',
  },
};

function batteryText(type: ToolType): string {
  switch (type) {
    case 'MAGNETIC_SWEEP':
      return `−${SWEEP_POWER_DRAW}/s battery`;
    case 'NET':
      return `−${NET_COST} battery`;
    case 'KINETIC':
      return `−${KINETIC_COST} battery`;
    case 'DRAG_SAIL':
      return `−${SAIL_DEPLOY_COST} battery / deploy`;
    default:
      return '';
  }
}

export function ToolPalette() {
  const { tools, stats } = useSimSnapshot(150);
  const activeTool = useSimStore((s) => s.activeTool);
  const setActiveTool = useSimStore((s) => s.setActiveTool);

  return (
    <div
      className="glass-panel pointer-events-auto flex flex-col gap-2 rounded-xl p-2 w-40"
      role="group"
      aria-label="Cleanup tools"
    >
      <h2 className="px-1 pt-0.5 text-[11px] font-bold uppercase tracking-widest text-slate-300">
        Cleanup Tools
      </h2>
      {tools.map((tool) => {
        const meta = TOOL_META[tool.type];
        const isActive = activeTool === tool.type;
        const locked = !tool.unlocked;
        const cooldownPct =
          tool.cooldown > 0 ? Math.max(0, tool.cooldownLeft / tool.cooldown) : 0;
        const busy = tool.status === 'COOLDOWN' || tool.status === 'DEPLOYING';
        const used = tool.status === 'USED';
        const sweepActive = tool.type === 'MAGNETIC_SWEEP' && tool.status === 'DEPLOYING';
        const unlockPct = tool.unlockAt > 0 ? Math.min(100, (stats.score / tool.unlockAt) * 100) : 100;

        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => setActiveTool(tool.type)}
            aria-pressed={isActive}
            disabled={used || locked}
            className={`relative overflow-hidden rounded-lg border px-3 py-2 text-left transition-all ${
              isActive
                ? 'shadow-glowCyan bg-orbit-panelSolid'
                : 'border-slate-700/80 hover:border-slate-500'
            } ${locked ? 'opacity-70' : ''}`}
            style={isActive ? { borderColor: meta.color, boxShadow: `0 0 18px ${meta.color}55` } : undefined}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-2 text-sm font-semibold text-white">
                <span aria-hidden className="text-base" style={{ color: locked ? '#64748b' : meta.color }}>
                  {locked ? '🔒' : meta.icon}
                </span>
                {tool.label}
              </span>
              <kbd className="rounded border border-slate-600 px-1 text-[10px] text-slate-400">
                {meta.key}
              </kbd>
            </div>
            {locked ? (
              <div className="mt-1.5">
                <p className="text-[11px] font-semibold text-slate-300">
                  Unlocks at {tool.unlockAt} pts
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                  {Math.round(stats.score)} / {tool.unlockAt}
                </p>
                <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-700/60">
                  <div
                    className="h-full rounded-full bg-orbit-amber/70 transition-[width] duration-300"
                    style={{ width: `${unlockPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-400 line-clamp-2">
                  {tool.description}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  {tool.type === 'LASER' ? (
                    <span className="font-mono text-[11px] text-orbit-red">
                      {stats.laserShots} shots · −{LASER_SHOT_COST} battery
                    </span>
                  ) : tool.type === 'ION_TUG' ? (
                    <span className="font-mono text-[11px] text-orbit-cyan">
                      Fuel {Math.round(tool.energy)}/{tool.energyMax}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-500">{batteryText(tool.type)}</span>
                  )}
                  {sweepActive && (
                    <span className="font-mono text-[11px] text-orbit-violet">active</span>
                  )}
                  {busy && !sweepActive && (
                    <span className="font-mono text-[11px] text-orbit-amber">
                      {Math.max(1, Math.ceil(tool.cooldownLeft))}s
                    </span>
                  )}
                  {used && (
                    <span className="font-mono text-[11px] text-slate-500">depleted</span>
                  )}
                </div>
              </>
            )}
            {busy && !sweepActive && (
              <div
                className="absolute bottom-0 left-0 h-0.5 bg-orbit-amber/70"
                style={{ width: `${(1 - cooldownPct) * 100}%` }}
              />
            )}
            {used && (
              <div className="absolute inset-0 bg-black/50" aria-hidden />
            )}
          </button>
        );
      })}
    </div>
  );
}
