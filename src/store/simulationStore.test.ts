import { describe, it, expect, beforeAll } from 'vitest';
import type { SimEvent } from '../types';

let useSimStore: any;
let simEngine: any;

beforeAll(async () => {
  // Force the host into sync-fallback mode so no real Worker is spawned in Node.
  (globalThis as { Worker?: unknown }).Worker = undefined;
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
    useSimStore.getState().setActiveTool('LASER');
    expect(useSimStore.getState().activeTool).toBe('LASER');
    useSimStore.getState().setActiveTool('LASER');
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
    useSimStore.getState().setActiveTool('DRAG_SAIL');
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

  it('host rejects deploys for unknown targets', () => {
    const res = simEngine.deployTool('ION_TUG', 'does-not-exist');
    expect(res.ok).toBe(false);
    expect(res.reason).toBeDefined();
  });
});
