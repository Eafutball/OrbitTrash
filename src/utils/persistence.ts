export interface PersistedSettings {
  muted: boolean;
  reducedMotion: boolean;
}

export interface PersistedRecords {
  bestScore: number;
  bestRemovals: number;
  bestTimeLeft: number;
  missionsPlayed: number;
  missionsWon: number;
}

export interface PersistedSave {
  settings: PersistedSettings;
  records: PersistedRecords;
}

export interface ResultOutcome {
  won: boolean;
  score: number;
  removals: number;
  timeLeft: number;
}

export interface RecordResult {
  newBestScore: boolean;
  newBestRemovals: boolean;
  newBestTimeLeft: boolean;
}

const STORAGE_KEY = 'orbittrash.save.v1';

const DEFAULTS: PersistedSave = {
  settings: { muted: false, reducedMotion: false },
  records: {
    bestScore: 0,
    bestRemovals: 0,
    bestTimeLeft: 0,
    missionsPlayed: 0,
    missionsWon: 0,
  },
};

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function cloneDefaults(): PersistedSave {
  return JSON.parse(JSON.stringify(DEFAULTS)) as PersistedSave;
}

function sanitize(parsed: unknown): PersistedSave {
  const save = cloneDefaults();
  if (typeof parsed !== 'object' || parsed === null) return save;
  const p = parsed as Partial<PersistedSave>;
  const s: Partial<PersistedSettings> = p.settings ?? {};
  const r: Partial<PersistedRecords> = p.records ?? {};
  save.settings.muted = typeof s.muted === 'boolean' ? s.muted : save.settings.muted;
  save.settings.reducedMotion =
    typeof s.reducedMotion === 'boolean' ? s.reducedMotion : save.settings.reducedMotion;
  save.records.bestScore = typeof r.bestScore === 'number' ? r.bestScore : 0;
  save.records.bestRemovals = typeof r.bestRemovals === 'number' ? r.bestRemovals : 0;
  save.records.bestTimeLeft = typeof r.bestTimeLeft === 'number' ? r.bestTimeLeft : 0;
  save.records.missionsPlayed = typeof r.missionsPlayed === 'number' ? r.missionsPlayed : 0;
  save.records.missionsWon = typeof r.missionsWon === 'number' ? r.missionsWon : 0;
  return save;
}

export function loadSave(): PersistedSave {
  if (!hasStorage()) return cloneDefaults();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaults();
    return sanitize(JSON.parse(raw) as unknown);
  } catch {
    return cloneDefaults();
  }
}

export function saveSave(data: PersistedSave): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked; persistence is best-effort.
  }
}

export function updateSettings(partial: Partial<PersistedSettings>): void {
  const save = loadSave();
  save.settings = { ...save.settings, ...partial };
  saveSave(save);
}

export function recordResult(outcome: ResultOutcome): RecordResult {
  const save = loadSave();
  const rec = save.records;
  rec.missionsPlayed += 1;
  if (outcome.won) rec.missionsWon += 1;

  const result: RecordResult = {
    newBestScore: outcome.score > rec.bestScore,
    newBestRemovals: outcome.removals > rec.bestRemovals,
    newBestTimeLeft: outcome.won && outcome.timeLeft > rec.bestTimeLeft,
  };
  if (result.newBestScore) rec.bestScore = outcome.score;
  if (result.newBestRemovals) rec.bestRemovals = outcome.removals;
  if (result.newBestTimeLeft) rec.bestTimeLeft = outcome.timeLeft;
  saveSave(save);
  return result;
}
