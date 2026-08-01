import { create } from 'zustand';
import type { SimEvent, ToolType } from '../types';
import { simEngine } from '../simulation/host';
import { audio, setMuted } from '../utils/audio';
import { formatNumber, formatSimTime } from '../utils/math';
import {
  loadSave,
  recordResult,
  updateSettings,
  type PersistedRecords,
} from '../utils/persistence';

export { simEngine };

const saved = loadSave();
setMuted(saved.settings.muted);

interface SimStore {
  activeTool: ToolType | null;
  selectedId: string | null;
  speed: number;
  paused: boolean;
  events: SimEvent[];
  helpOpen: boolean;
  educational: boolean;
  reducedMotion: boolean;
  muted: boolean;
  records: PersistedRecords;
  shakeKey: number;
  setActiveTool: (t: ToolType | null) => void;
  select: (id: string | null) => void;
  setSpeed: (s: number) => void;
  togglePause: () => void;
  setPaused: (p: boolean) => void;
  toggleMuted: () => void;
  setHelpOpen: (open: boolean) => void;
  setEducational: (on: boolean) => void;
  toggleReducedMotion: () => void;
  triggerShake: () => void;
  reset: () => void;
  pushEvent: (ev: SimEvent) => void;
  clearEvents: () => void;
}

export const useSimStore = create<SimStore>((set, get) => ({
  activeTool: null,
  selectedId: null,
  speed: 1,
  paused: false,
  events: [],
  helpOpen: false,
  educational: true,
  reducedMotion: saved.settings.reducedMotion,
  muted: saved.settings.muted,
  records: saved.records,
  shakeKey: 0,

  setActiveTool: (t) => {
    if (t !== get().activeTool) audio.blip();
    set({ activeTool: t === get().activeTool ? null : t });
  },
  select: (id) => {
    if (id) audio.blip();
    set({ selectedId: id });
  },
  setSpeed: (s) => {
    simEngine.speed = s;
    set({ speed: s });
  },
  togglePause: () => {
    simEngine.paused = !simEngine.paused;
    set({ paused: simEngine.paused });
  },
  setPaused: (p) => {
    simEngine.paused = p;
    set({ paused: simEngine.paused });
  },
  toggleMuted: () => {
    const m = !get().muted;
    setMuted(m);
    set({ muted: m });
    updateSettings({ muted: m });
  },
  setHelpOpen: (open) => set({ helpOpen: open }),
  setEducational: (on) => set({ educational: on }),
  toggleReducedMotion: () => {
    const m = !get().reducedMotion;
    set({ reducedMotion: m });
    updateSettings({ reducedMotion: m });
  },
  triggerShake: () => set({ shakeKey: get().shakeKey + 1 }),
  reset: () => {
    simEngine.reset();
    set({ events: [], activeTool: null, selectedId: null, paused: false, speed: 1 });
    simEngine.speed = 1;
  },
  pushEvent: (ev) => set({ events: [...get().events.slice(-19), ev] }),
  clearEvents: () => set({ events: [] }),
}));

export function notice(message: string, severity: SimEvent['severity'] = 'info'): void {
  useSimStore.getState().pushEvent({
    id: Date.now(),
    kind: 'NOTICE',
    message,
    severity,
    time: simEngine.mission.elapsed,
  });
}

function applyMissionResult(won: boolean): void {
  const { stats, mission } = simEngine;
  const timeLeft = Math.max(0, mission.deadline - mission.elapsed);
  const flags = recordResult({
    won,
    score: stats.score,
    removals: stats.removals,
    timeLeft,
  });
  useSimStore.setState({ records: loadSave().records });
  const newBests: string[] = [];
  if (flags.newBestScore) newBests.push(`${formatNumber(stats.score)} points`);
  if (flags.newBestRemovals) newBests.push(`${stats.removals} objects removed`);
  if (flags.newBestTimeLeft) newBests.push(`${formatSimTime(timeLeft)} left`);
  if (newBests.length > 0) {
    notice(`New personal best: ${newBests.join(' · ')}.`, 'success');
  }
}

simEngine.onEvent((ev) => {
  const store = useSimStore.getState();
  store.pushEvent(ev);
  switch (ev.kind) {
    case 'KESSLER':
      store.triggerShake();
      audio.kessler();
      break;
    case 'COLLISION':
      audio.explosion();
      break;
    case 'OBJECT_REMOVED':
      audio.deorbit();
      break;
    case 'TOOL_DEPLOYED':
      if (ev.meta === 'FRAGMENT_COLLECTOR') audio.collect();
      else if (ev.meta === 'MAGNETIC_SWEEP') audio.sweep();
      else if (ev.meta === 'NET') audio.net();
      else if (ev.meta === 'ROBOTIC_ARM') audio.arm();
      else if (ev.meta === 'HARPOON') audio.harpoon();
      else if (ev.meta === 'CLEANUP_DRONE') audio.drone();
      break;
    case 'TOOL_UNLOCKED':
    case 'TOOL_UPGRADED':
      audio.unlock();
      break;
    case 'SOLAR_STORM':
      audio.storm();
      break;
    case 'POWER_LOW':
      audio.warn();
      break;
    case 'MISSION_SUCCESS':
      audio.win();
      applyMissionResult(true);
      store.setPaused(true);
      break;
    case 'MISSION_FAILED':
      audio.lose();
      applyMissionResult(false);
      store.setPaused(true);
      break;
  }
});

export const useDeployTool = () => {
  const activeTool = useSimStore((s) => s.activeTool);
  return (targetId: string): { ok: boolean; reason?: string } => {
    if (!activeTool) return { ok: false, reason: 'Select a tool first.' };
    const res = simEngine.deployTool(activeTool, targetId);
    if (!res.ok) notice(res.reason ?? 'Cannot deploy tool.', 'warning');
    return res;
  };
};
