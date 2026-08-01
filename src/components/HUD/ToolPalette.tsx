import type { ToolState, ToolType } from '../../types';
import { useSimStore } from '../../store/simulationStore';
import { useSimSnapshot } from '../../hooks/useSimSnapshot';
import {
  COLLECTOR_COST,
  ARM_COST_LEVELS,
  SWEEP_COST_LEVELS,
  SWEEP_RADIUS_LEVELS,
  NET_COST_LEVELS,
  NET_CAPACITY_LEVELS,
  HARPOON_COST,
  DRONE_COST_LEVELS,
  DRONE_RADIUS_LEVELS,
} from '../../simulation/engine';

const TOOL_META: Record<
  ToolType,
  { key: string; color: string; icon: string; short: string }
> = {
  FRAGMENT_COLLECTOR: {
    key: '1',
    color: '#35d0ff',
    icon: '⛏️',
    short: 'Collector',
  },
  ROBOTIC_ARM: {
    key: '2',
    color: '#39ffa0',
    icon: '✋',
    short: 'Arm',
  },
  MAGNETIC_SWEEP: {
    key: '3',
    color: '#b18cff',
    icon: '◉',
    short: 'Sweep',
  },
  NET: {
    key: '4',
    color: '#35d0ff',
    icon: '◍',
    short: 'Net',
  },
  HARPOON: {
    key: '5',
    color: '#ffb347',
    icon: '🪝',
    short: 'Harpoon',
  },
  CLEANUP_DRONE: {
    key: '6',
    color: '#ff8ad4',
    icon: '🚀',
    short: 'Drone',
  },
};

function costText(tool: ToolState): string {
  switch (tool.type) {
    case 'FRAGMENT_COLLECTOR':
      return `−${COLLECTOR_COST} battery / capture`;
    case 'ROBOTIC_ARM':
      return `−${ARM_COST_LEVELS[tool.level - 1]} battery`;
    case 'MAGNETIC_SWEEP':
      return `−${SWEEP_COST_LEVELS[tool.level - 1]} battery · ${SWEEP_RADIUS_LEVELS[tool.level - 1]} km`;
    case 'NET':
      return `−${NET_COST_LEVELS[tool.level - 1]} battery · ${NET_CAPACITY_LEVELS[tool.level - 1]} frags`;
    case 'HARPOON':
      return `−${HARPOON_COST} battery`;
    case 'CLEANUP_DRONE':
      return `−${DRONE_COST_LEVELS[tool.level - 1]} battery · ${DRONE_RADIUS_LEVELS[tool.level - 1]} km`;
  }
}

export function ToolPalette() {
  const { tools, stats } = useSimSnapshot(150);
  const activeTool = useSimStore((s) => s.activeTool);
  const setActiveTool = useSimStore((s) => s.setActiveTool);

  return (
    <div
      className="glass-panel pointer-events-auto flex flex-col gap-2 rounded-xl p-2 w-44"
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
        const unlockPct = tool.unlockAt > 0 ? Math.min(100, (stats.score / tool.unlockAt) * 100) : 100;
        const maxed = tool.level >= tool.maxLevel;
        const nextUpgrade = tool.upgradeAt[tool.level - 1];
        const upgradePct =
          nextUpgrade != null ? Math.min(100, (stats.score / nextUpgrade) * 100) : 100;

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
              <span className="flex items-center gap-1">
                {!locked && tool.maxLevel > 1 && (
                  <span className="rounded bg-slate-700/60 px-1 text-[10px] font-semibold text-orbit-cyan">
                    Lv {tool.level}
                  </span>
                )}
                <kbd className="rounded border border-slate-600 px-1 text-[10px] text-slate-400">
                  {meta.key}
                </kbd>
              </span>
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
                  {tool.type === 'ROBOTIC_ARM' ? (
                    <span className="font-mono text-[11px] text-orbit-green">
                      {stats.captures} captures · {costText(tool)}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-500">{costText(tool)}</span>
                  )}
                  {busy && (
                    <span className="font-mono text-[11px] text-orbit-amber">
                      {Math.max(1, Math.ceil(tool.cooldownLeft))}s
                    </span>
                  )}
                  {used && (
                    <span className="font-mono text-[11px] text-slate-500">depleted</span>
                  )}
                </div>
                {!maxed && (
                  <div className="mt-1.5">
                    <p className="text-[10px] font-semibold text-slate-500">
                      Upgrade {nextUpgrade} pts → Lv {tool.level + 1}
                    </p>
                    <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-slate-700/60">
                      <div
                        className="h-full rounded-full bg-orbit-cyan/70 transition-[width] duration-300"
                        style={{ width: `${upgradePct}%` }}
                      />
                    </div>
                  </div>
                )}
              </>
            )}
            {busy && (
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
