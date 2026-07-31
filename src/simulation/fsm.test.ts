import { describe, it, expect } from 'vitest';
import { MissionFSM } from './fsm';

describe('MissionFSM', () => {
  it('starts ACTIVE and running', () => {
    const fsm = new MissionFSM();
    expect(fsm.state).toBe('ACTIVE');
    expect(fsm.isRunning).toBe(true);
    expect(fsm.isPaused).toBe(false);
    expect(fsm.isTerminal).toBe(false);
  });

  it('pauses and resumes', () => {
    const fsm = new MissionFSM();
    expect(fsm.send('pause').ok).toBe(true);
    expect(fsm.state).toBe('PAUSED');
    expect(fsm.isPaused).toBe(true);
    expect(fsm.isRunning).toBe(true);
    expect(fsm.send('resume').ok).toBe(true);
    expect(fsm.state).toBe('ACTIVE');
  });

  it('rejects pause/resume after the mission has ended', () => {
    const fsm = new MissionFSM();
    fsm.send('win');
    expect(fsm.state).toBe('SUCCESS');
    expect(fsm.send('pause').ok).toBe(false);
    expect(fsm.send('resume').ok).toBe(false);
    expect(fsm.send('lose').ok).toBe(false);
  });

  it('win/lose only fire from running states', () => {
    const fsm = new MissionFSM();
    fsm.send('pause');
    expect(fsm.send('win').ok).toBe(true);
    expect(fsm.state).toBe('SUCCESS');
    expect(fsm.send('win').ok).toBe(false);
  });

  it('reset returns any terminal state to ACTIVE', () => {
    const fsm = new MissionFSM();
    fsm.send('lose');
    expect(fsm.isTerminal).toBe(true);
    expect(fsm.send('reset').ok).toBe(true);
    expect(fsm.state).toBe('ACTIVE');
    expect(fsm.isRunning).toBe(true);
  });

  it('is idempotent for repeated pause events', () => {
    const fsm = new MissionFSM();
    expect(fsm.send('pause').ok).toBe(true);
    expect(fsm.send('pause').ok).toBe(true);
    expect(fsm.state).toBe('PAUSED');
  });
});
