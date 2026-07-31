import { useMemo } from 'react';
import type { SimBody } from '../../types';
import { simEngine } from '../../store/simulationStore';
import { useSimStore } from '../../store/simulationStore';
import { useSimSnapshot } from '../../hooks/useSimSnapshot';
import { formatNumber } from '../../utils/math';

const TYPE_LABEL: Record<SimBody['type'], string> = {
  DEBRIS: 'Debris Fragment',
  SATELLITE: 'Active Satellite',
  INACTIVE_SATELLITE: 'Derelict Satellite',
};

const TYPE_COLOR: Record<SimBody['type'], string> = {
  DEBRIS: '#ff7a3d',
  SATELLITE: '#39ffa0',
  INACTIVE_SATELLITE: '#ffb347',
};

function riskOf(body: SimBody): { label: string; color: string } {
  const alt = Math.sqrt(
    body.pos.x * body.pos.x + body.pos.y * body.pos.y + body.pos.z * body.pos.z,
  ) - 6371;
  if (body.type === 'DEBRIS') {
    if (alt < 1500) return { label: 'HIGH', color: '#ff4d5e' };
    if (alt < 6000) return { label: 'MEDIUM', color: '#ffb347' };
    return { label: 'LOW', color: '#39ffa0' };
  }
  if (body.type === 'SATELLITE') return { label: 'VALUABLE', color: '#35d0ff' };
  if (alt < 1500) return { label: 'MEDIUM', color: '#ffb347' };
  return { label: 'LOW', color: '#39ffa0' };
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 py-0.5">
      <span className="text-[11px] uppercase tracking-wider text-slate-400">{label}</span>
      <span className="font-mono text-xs text-white">{value}</span>
    </div>
  );
}

export function InfoSidebar() {
  const selectedId = useSimStore((s) => s.selectedId);
  const select = useSimStore((s) => s.select);
  const educational = useSimStore((s) => s.educational);
  const { mission } = useSimSnapshot(250);

  const body = useMemo(
    () => (selectedId ? simEngine.bodyIndex.get(selectedId) : undefined),
    [selectedId],
  );

  return (
    <div className="glass-panel pointer-events-auto flex w-64 flex-col gap-2 rounded-xl p-3">
      {body && !body.removed ? (
        <>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-white">{body.label}</h2>
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: TYPE_COLOR[body.type] }}
              >
                {body.id === 'laser-station' ? 'Tool Platform' : TYPE_LABEL[body.type]}
              </span>
            </div>
            <button
              type="button"
              onClick={() => select(null)}
              aria-label="Deselect object"
              className="rounded-md border border-slate-600 px-1.5 text-xs text-slate-400 hover:text-white"
            >
              ×
            </button>
          </div>

          <div className="rounded-lg bg-black/30 px-2 py-1">
            <Row label="Altitude" value={`${formatNumber(Math.round(alt(body)))} km`} />
            <Row label="Speed" value={`${(speedOf(body)).toFixed(2)} km/s`} />
            <Row label="Mass" value={`${body.mass.toFixed(2)} t`} />
            <Row
              label="Risk"
              value={
                <span style={{ color: riskOf(body).color }}>{riskOf(body).label}</span>
              }
            />
            {body.sail && <Row label="Status" value="🪂 Drag sail" />}
            {body.tug && <Row label="Status" value="🔗 Being towed" />}
            {body.toolTarget && body.type === 'DEBRIS' && (
              <Row label="Status" value="Cleanup engaged" />
            )}
          </div>
          <p className="text-[11px] leading-snug text-slate-400">
            {body.type === 'DEBRIS'
              ? 'Fragments like this threaten active satellites. Select a cleanup tool on the left, then click to deploy on this object.'
              : body.type === 'SATELLITE'
                ? 'A functioning spacecraft. Protect these — losing one costs points and creates debris.'
                : 'An abandoned spacecraft. It can still collide: tow it down with an ion tug or give it a drag sail.'}
          </p>
        </>
      ) : (
        <>
          <h2 className="text-sm font-bold text-white">Mission Objective</h2>
          <p className="text-[11px] leading-snug text-slate-300">
            Reduce debris from{' '}
            <span className="font-mono text-orbit-orange">
              {formatNumber(mission.initialDebris)}
            </span>{' '}
            to{' '}
            <span className="font-mono text-orbit-green">
              {formatNumber(mission.debrisWin)}
            </span>{' '}
            or fewer before time runs out.
          </p>
          <p className="text-[11px] leading-snug text-slate-400">
            Losing control (debris exceeds{' '}
            <span className="font-mono text-orbit-red">{formatNumber(mission.debrisFail)}</span>{' '}
            or a Kessler cascade starts) means mission failure.
          </p>
          <div className="mt-1 rounded-lg bg-black/30 px-2 py-1.5 text-[11px] leading-snug text-slate-300">
            <span className="font-semibold text-orbit-cyan">How to play:</span>{' '}
            pick a tool (keys 1–6), then click debris in orbit to deploy it. You
            start with the ion tug — earn score to unlock the laser, drag sail,
            and the area-based magnetic sweep, net, and kinetic rod. Laser, net,
            and kinetic cost battery; the sweep and tug drain it over time. Solar
            storms raise LEO drag and dim your panels. Space pauses, Esc deselects.
          </div>
        </>
      )}

      {educational && (
        <div className="mt-1 border-t border-orbit-edge pt-2">
          <h3 className="text-[11px] font-bold uppercase tracking-widest text-orbit-cyan">
            Physics notes
          </h3>
          <p className="mt-1 text-[11px] leading-snug text-slate-400">
            Objects orbit because Earth's gravity continuously bends their velocity
            into a curve. In LEO, trace amounts of atmosphere steal speed over time —
            enough drag and an object spirals in and burns up. Collisions shatter
            spacecraft into clouds of new fragments: that chain reaction is Kessler
            Syndrome. During a solar storm the upper atmosphere expands, so drag
            reaches higher and particles decay faster — but your solar panels
            harvest less light.
          </p>
        </div>
      )}
    </div>
  );
}

function alt(b: SimBody): number {
  return (
    Math.sqrt(b.pos.x * b.pos.x + b.pos.y * b.pos.y + b.pos.z * b.pos.z) - 6371
  );
}

function speedOf(b: SimBody): number {
  return Math.sqrt(b.vel.x * b.vel.x + b.vel.y * b.vel.y + b.vel.z * b.vel.z);
}
