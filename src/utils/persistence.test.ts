import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  loadSave,
  saveSave,
  updateSettings,
  recordResult,
} from './persistence';

const DEFAULTS = {
  settings: { muted: false, reducedMotion: false },
  records: {
    bestScore: 0,
    bestRemovals: 0,
    bestTimeLeft: 0,
    missionsPlayed: 0,
    missionsWon: 0,
  },
};

describe('persistence', () => {
  const map = new Map<string, string>();
  const fake = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
  };
  const STORAGE_KEY = 'orbittrash.save.v1';

  beforeEach(() => {
    map.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns defaults when storage is unavailable', () => {
    expect(loadSave()).toEqual(DEFAULTS);
  });

  it('returns defaults when storage is empty', () => {
    vi.stubGlobal('window', { localStorage: fake });
    expect(loadSave()).toEqual(DEFAULTS);
  });

  it('round-trips a full save', () => {
    vi.stubGlobal('window', { localStorage: fake });
    const data = {
      settings: { muted: true, reducedMotion: true },
      records: {
        bestScore: 42,
        bestRemovals: 7,
        bestTimeLeft: 120,
        missionsPlayed: 3,
        missionsWon: 1,
      },
    };
    saveSave(data);
    expect(map.get(STORAGE_KEY)).toBe(JSON.stringify(data));
    expect(loadSave()).toEqual(data);
  });

  it('merges partial saves with defaults', () => {
    vi.stubGlobal('window', { localStorage: fake });
    map.set(STORAGE_KEY, JSON.stringify({ settings: { muted: true } }));
    const save = loadSave();
    expect(save.settings.muted).toBe(true);
    expect(save.settings.reducedMotion).toBe(false);
  });

  it('falls back to defaults on corrupt data', () => {
    vi.stubGlobal('window', { localStorage: fake });
    map.set(STORAGE_KEY, 'not-json{');
    expect(loadSave()).toEqual(DEFAULTS);
  });

  it('updateSettings merges partial settings', () => {
    vi.stubGlobal('window', { localStorage: fake });
    updateSettings({ muted: true });
    const save = loadSave();
    expect(save.settings.muted).toBe(true);
    expect(save.settings.reducedMotion).toBe(false);
  });

  it('recordResult updates records and reports new bests', () => {
    vi.stubGlobal('window', { localStorage: fake });
    let res = recordResult({ won: true, score: 100, removals: 10, timeLeft: 30 });
    expect(res).toEqual({
      newBestScore: true,
      newBestRemovals: true,
      newBestTimeLeft: true,
    });
    res = recordResult({ won: true, score: 80, removals: 20, timeLeft: 10 });
    expect(res).toEqual({
      newBestScore: false,
      newBestRemovals: true,
      newBestTimeLeft: false,
    });
    expect(loadSave().records).toEqual({
      bestScore: 100,
      bestRemovals: 20,
      bestTimeLeft: 30,
      missionsPlayed: 2,
      missionsWon: 2,
    });
  });

  it('never sets bestTimeLeft from a failed mission', () => {
    vi.stubGlobal('window', { localStorage: fake });
    const res = recordResult({ won: false, score: 5, removals: 1, timeLeft: 999 });
    expect(res.newBestTimeLeft).toBe(false);
    const rec = loadSave().records;
    expect(rec.missionsWon).toBe(0);
    expect(rec.bestTimeLeft).toBe(0);
    expect(rec.missionsPlayed).toBe(1);
  });
});
