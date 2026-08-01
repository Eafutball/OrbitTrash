/// <reference lib="webworker" />
import { SimEngine } from './engine';
import { buildFullState, buildRenderState } from './workerProtocol';
import type { WorkerCommand, WorkerMessage } from './workerProtocol';

declare const self: DedicatedWorkerGlobalScope;

const engine = new SimEngine();
let sentEvents = 0;

function postRender(): void {
  const state = buildRenderState(engine);
  const msg: WorkerMessage = { type: 'RENDER', state };
  // Zero-copy: transfer the typed-array buffers instead of structured-cloning
  // ~87 KB per frame on the main thread.
  self.postMessage(
    msg,
    [
      state.positions.buffer,
      state.flags.buffer,
      state.radii.buffer,
      state.sailGrow.buffer,
    ],
  );
}

function postFull(): void {
  const state = buildFullState(engine, sentEvents);
  sentEvents = state.sentEvents;
  const msg: WorkerMessage = { type: 'FULL', state };
  self.postMessage(msg);
}

self.onmessage = (e: MessageEvent<WorkerCommand>) => {
  const msg = e.data;
  switch (msg.type) {
    case 'SET_PAUSED':
      engine.setPaused(msg.paused);
      break;
    case 'SET_SPEED':
      engine.speed = msg.speed;
      break;
    case 'RESET':
      engine.reset();
      sentEvents = 0;
      postRender();
      postFull();
      break;
    case 'DEPLOY': {
      const res = engine.deployTool(msg.tool, msg.targetId);
      const out: WorkerMessage = {
        type: 'DEPLOY_RESULT',
        requestId: msg.requestId,
        ok: res.ok,
        reason: res.reason,
      };
      self.postMessage(out);
      break;
    }
  }
};

postRender();
postFull();

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  engine.step(dt);
  if (!engine.paused) postRender();
}, 33);

setInterval(postFull, 400);

export {};
