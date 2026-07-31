/**
 * Lightweight finite-state machine for the mission lifecycle.
 *
 * States:   ACTIVE -> PAUSED (pause/resume), ACTIVE|PAUSED -> SUCCESS/FAILED,
 *           any state -> ACTIVE via reset.
 *
 * Guards live in the transition table: an event is silently rejected when the
 * current state has no entry for it (e.g. pausing after the mission ended, or
 * double-firing a win). This makes race conditions around pause/reset (key R)
 * and win/lose impossible to express.
 */
export type FsmState = 'ACTIVE' | 'PAUSED' | 'SUCCESS' | 'FAILED';
export type FsmEvent = 'pause' | 'resume' | 'win' | 'lose' | 'reset';

const TRANSITIONS: Record<FsmState, Partial<Record<FsmEvent, FsmState>>> = {
  ACTIVE: { pause: 'PAUSED', win: 'SUCCESS', lose: 'FAILED', reset: 'ACTIVE' },
  PAUSED: { pause: 'PAUSED', resume: 'ACTIVE', win: 'SUCCESS', lose: 'FAILED', reset: 'ACTIVE' },
  SUCCESS: { reset: 'ACTIVE' },
  FAILED: { reset: 'ACTIVE' },
};

export interface FsmTransition {
  ok: boolean;
  from: FsmState;
  to: FsmState;
  event: FsmEvent;
}

export class MissionFSM {
  state: FsmState = 'ACTIVE';

  /** Attempt to fire an event. Returns the (possibly rejected) transition. */
  send(event: FsmEvent): FsmTransition {
    const from = this.state;
    const next = TRANSITIONS[from][event];
    if (next === undefined) {
      return { ok: false, from, to: from, event };
    }
    this.state = next;
    return { ok: true, from, to: next, event };
  }

  get isRunning(): boolean {
    return this.state === 'ACTIVE' || this.state === 'PAUSED';
  }

  get isPaused(): boolean {
    return this.state === 'PAUSED';
  }

  get isTerminal(): boolean {
    return this.state === 'SUCCESS' || this.state === 'FAILED';
  }
}
