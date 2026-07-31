/// <reference lib="webworker" />
import { SimEngine } from './engine';
import { buildFullState, buildRenderState } from './workerProtocol';
import type { WorkerCommand, WorkerMessage } from './workerProtocol';

declare const self: DedicatedWorkerGlobalScope;

const engine = new SimEngine();
let sentEvents = 0;

function postRender(): void {
  const msg: WorkerMessage = { type: 'RENDER', state: buildRenderState(engine) };
  self.postMessage(msg);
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
  postRender();
}, 16);

setInterval(postFull, 100);

export {};
