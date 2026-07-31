import type { ToolType } from '../../types';
import { useSimStore } from '../../store/simulationStore';
import { useSimSnapshot } from '../../hooks/useSimSnapshot';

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
};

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
        const cooldownPct =
          tool.cooldown > 0 ? Math.max(0, tool.cooldownLeft / tool.cooldown) : 0;
        const busy = tool.status === 'COOLDOWN' || tool.status === 'DEPLOYING';
        const used = tool.status === 'USED';

        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => setActiveTool(tool.type)}
            aria-pressed={isActive}
            disabled={used}
            className={`relative overflow-hidden rounded-lg border px-3 py-2 text-left transition-all ${
              isActive
                ? 'shadow-glowCyan bg-orbit-panelSolid'
                : 'border-slate-700/80 hover:border-slate-500'
            }`}
            style={isActive ? { borderColor: meta.color, boxShadow: `0 0 18px ${meta.color}55` } : undefined}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-2 text-sm font-semibold text-white">
                <span aria-hidden className="text-base" style={{ color: meta.color }}>
                  {meta.icon}
                </span>
                {tool.label}
              </span>
              <kbd className="rounded border border-slate-600 px-1 text-[10px] text-slate-400">
                {meta.key}
              </kbd>
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-400 line-clamp-2">
              {tool.description}
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              {tool.type === 'LASER' ? (
                <span className="font-mono text-[11px] text-orbit-red">
                  {stats.laserShots} shots · −40 battery
                </span>
              ) : tool.type === 'ION_TUG' ? (
                <span className="font-mono text-[11px] text-orbit-cyan">
                  Fuel {Math.round(tool.energy)}/{tool.energyMax}
                </span>
              ) : (
                <span className="text-[10px] text-slate-500">−{30} battery / deploy</span>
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
