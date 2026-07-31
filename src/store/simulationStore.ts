import { create } from 'zustand';
import type { SimEvent, ToolType } from '../types';
import { simEngine } from '../simulation/host';
import { audio, setMuted } from '../utils/audio';

export { simEngine };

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
  reducedMotion: false,
  muted: false,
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
  },
  setHelpOpen: (open) => set({ helpOpen: open }),
  setEducational: (on) => set({ educational: on }),
  toggleReducedMotion: () => set({ reducedMotion: !get().reducedMotion }),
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
      if (ev.meta === 'LASER') audio.laser();
      else if (ev.meta === 'ION_TUG') audio.tug();
      else if (ev.meta === 'DRAG_SAIL') audio.sail();
      else if (ev.meta === 'MAGNETIC_SWEEP') audio.sweep();
      else if (ev.meta === 'NET') audio.net();
      else if (ev.meta === 'KINETIC') audio.kinetic();
      break;
    case 'TOOL_UNLOCKED':
      audio.unlock();
      break;
    case 'SOLAR_STORM':
      audio.storm();
      break;
    case 'POWER_LOW':
    case 'FUEL_LOW':
      audio.warn();
      break;
    case 'MISSION_SUCCESS':
      audio.win();
      store.setPaused(true);
      break;
    case 'MISSION_FAILED':
      audio.lose();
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
