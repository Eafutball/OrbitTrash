import { useSimStore } from '../../store/simulationStore';

const SEVERITY_STYLE: Record<string, { border: string; icon: string }> = {
  info: { border: 'border-orbit-cyan/40', icon: 'ℹ' },
  warning: { border: 'border-orbit-amber/50', icon: '⚠' },
  danger: { border: 'border-orbit-red/60', icon: '☢' },
  success: { border: 'border-orbit-green/50', icon: '✓' },
};

export function Notifications() {
  const events = useSimStore((s) => s.events);

  return (
    <div className="pointer-events-none absolute left-1/2 top-16 z-30 flex w-[420px] max-w-[90vw] -translate-x-1/2 flex-col items-center gap-1.5">
      {events.slice(-4).map((ev) => {
        const style = SEVERITY_STYLE[ev.severity];
        return (
          <div
            key={ev.id}
            className={`glass-panel animate-fadeUp flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs ${style.border}`}
            role="status"
            aria-live="polite"
          >
            <span aria-hidden className="shrink-0 text-sm">
              {style.icon}
            </span>
            <span className="line-clamp-2">{ev.message}</span>
          </div>
        );
      })}
    </div>
  );
}
