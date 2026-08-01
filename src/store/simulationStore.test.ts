import { describe, it, expect, beforeAll, vi } from 'vitest';
import type { SimEvent } from '../types';

let useSimStore: any;
let simEngine: any;

beforeAll(async () => {
  // Force the host into sync-fallback mode so no real Worker is spawned in Node.
  (globalThis as { Worker?: unknown }).Worker = undefined;
  // Provide an in-memory localStorage so persistence writes are observable.
  const map = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, String(v)),
      removeItem: (k: string) => void map.delete(k),
    },
  };
  const store = await import('./simulationStore');
  useSimStore = store.useSimStore;
  simEngine = store.simEngine;
});

describe('simulationStore', () => {
  it('exposes initial UI state', () => {
    const s = useSimStore.getState();
    expect(s.activeTool).toBeNull();
    expect(s.selectedId).toBeNull();
    expect(s.speed).toBe(1);
    expect(s.paused).toBe(false);
    expect(s.helpOpen).toBe(false);
    expect(s.educational).toBe(true);
    expect(s.reducedMotion).toBe(false);
    expect(s.muted).toBe(false);
    expect(s.events).toEqual([]);
  });

  it('toggles the active tool', () => {
    useSimStore.getState().setActiveTool('ROBOTIC_ARM');
    expect(useSimStore.getState().activeTool).toBe('ROBOTIC_ARM');
    useSimStore.getState().setActiveTool('ROBOTIC_ARM');
    expect(useSimStore.getState().activeTool).toBeNull();
  });

  it('selects objects', () => {
    useSimStore.getState().select('sat-1');
    expect(useSimStore.getState().selectedId).toBe('sat-1');
    useSimStore.getState().select(null);
    expect(useSimStore.getState().selectedId).toBeNull();
  });

  it('routes pause through the host engine', () => {
    useSimStore.getState().togglePause();
    expect(simEngine.paused).toBe(true);
    expect(useSimStore.getState().paused).toBe(true);
    useSimStore.getState().togglePause();
    expect(simEngine.paused).toBe(false);
    expect(useSimStore.getState().paused).toBe(false);
  });

  it('pushes events and caps the history', () => {
    for (let i = 0; i < 25; i++) {
      const ev: SimEvent = {
        id: i,
        kind: 'NOTICE',
        message: `msg ${i}`,
        severity: 'info',
        time: i,
      };
      useSimStore.getState().pushEvent(ev);
    }
    const events = useSimStore.getState().events;
    expect(events.length).toBe(20);
    expect(events[events.length - 1].message).toBe('msg 24');
  });

  it('reset clears events, selection, and pause state', () => {
    useSimStore.getState().pushEvent({
      id: 1,
      kind: 'NOTICE',
      message: 'x',
      severity: 'info',
      time: 1,
    });
    useSimStore.getState().setActiveTool('MAGNETIC_SWEEP');
    useSimStore.getState().select('sat-2');
    useSimStore.getState().setPaused(true);

    useSimStore.getState().reset();

    const s = useSimStore.getState();
    expect(s.events).toEqual([]);
    expect(s.activeTool).toBeNull();
    expect(s.selectedId).toBeNull();
    expect(s.paused).toBe(false);
    expect(simEngine.paused).toBe(false);
  });

  it('mutes and unmutes audio state', () => {
    expect(useSimStore.getState().muted).toBe(false);
    useSimStore.getState().toggleMuted();
    expect(useSimStore.getState().muted).toBe(true);
    useSimStore.getState().toggleMuted();
    expect(useSimStore.getState().muted).toBe(false);
  });

  it('persists muted and reduced-motion toggles to localStorage', () => {
    useSimStore.getState().toggleMuted();
    useSimStore.getState().toggleReducedMotion();
    const raw = (globalThis as { window: { localStorage: { getItem: (k: string) => string | null } } })
      .window.localStorage.getItem('orbittrash.save.v1');
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as { settings: { muted: boolean; reducedMotion: boolean } };
    expect(parsed.settings.muted).toBe(true);
    expect(parsed.settings.reducedMotion).toBe(true);
    useSimStore.getState().toggleMuted();
    useSimStore.getState().toggleReducedMotion();
  });

  it('exposes the loaded personal records', () => {
    const records = useSimStore.getState().records;
    expect(records.bestScore).toBe(0);
    expect(records.missionsPlayed).toBe(0);
  });

  it('hydrates saved accessibility settings from localStorage', async () => {
    vi.resetModules();
    (globalThis as { window: { localStorage: { setItem: (k: string, v: string) => void } } })
      .window.localStorage.setItem(
        'orbittrash.save.v1',
        JSON.stringify({ settings: { muted: true, reducedMotion: true } }),
      );
    const fresh = await import('./simulationStore');
    expect(fresh.useSimStore.getState().muted).toBe(true);
    expect(fresh.useSimStore.getState().reducedMotion).toBe(true);
  });

  it('host rejects deploys for unknown targets', () => {
    const res = simEngine.deployTool('FRAGMENT_COLLECTOR', 'does-not-exist');
    expect(res.ok).toBe(false);
    expect(res.reason).toBeDefined();
  });
});
