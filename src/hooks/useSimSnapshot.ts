import { useEffect, useReducer } from 'react';
import { simEngine } from '../store/simulationStore';

export function useSimSnapshot(intervalMs = 200) {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const id = window.setInterval(() => force(), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return {
    stats: simEngine.stats,
    mission: simEngine.mission,
    tools: simEngine.tools,
    bodies: simEngine.bodies,
  };
}
