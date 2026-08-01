/**
 * Procedural sound effects via the Web Audio API — no external assets.
 * A shared AudioContext is created lazily on the first user gesture.
 */

type AudioCtx = AudioContext;

let ctx: AudioCtx | null = null;
let master: GainNode | null = null;
let muted = false;

export function initAudio(): void {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  try {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    ctx = ac;
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ac.destination);
  } catch {
    // Audio is a progressive enhancement — fail silently.
  }
}

export function setMuted(m: boolean): void {
  muted = m;
  if (ctx && master) {
    master.gain.setTargetAtTime(m ? 0 : 0.5, ctx.currentTime, 0.01);
  }
}

export function isMuted(): boolean {
  return muted;
}

function tone(
  freq: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  slideTo?: number,
  delay = 0,
): void {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(
  dur: number,
  filterFreq: number,
  gain: number,
  type: BiquadFilterType = 'lowpass',
  delay = 0,
): void {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t0);
}

export const audio = {
  blip(): void {
    tone(880, 0.07, 'sine', 0.15, 1320);
  },
  arm(): void {
    tone(1400, 0.15, 'triangle', 0.1, 520);
    noise(0.12, 2600, 0.08, 'bandpass');
  },
  collect(): void {
    tone(1100, 0.12, 'square', 0.06, 880);
    tone(1760, 0.1, 'sine', 0.05, 660);
  },
  sweep(): void {
    tone(160, 0.8, 'sawtooth', 0.07, 90);
    tone(320, 0.6, 'sine', 0.05, 180);
  },
  net(): void {
    noise(0.4, 1400, 0.12, 'bandpass');
    tone(760, 0.3, 'sine', 0.07, 420);
  },
  harpoon(): void {
    noise(0.25, 1800, 0.14, 'highpass');
    tone(300, 0.5, 'sine', 0.1, 90);
  },
  drone(): void {
    noise(0.5, 2400, 0.1, 'bandpass');
    tone(240, 0.5, 'sawtooth', 0.05, 120);
    tone(360, 0.4, 'sine', 0.04, 180);
  },
  unlock(): void {
    tone(523, 0.12, 'triangle', 0.14);
    tone(659, 0.12, 'triangle', 0.14, undefined, 0.1);
    tone(784, 0.22, 'triangle', 0.16, undefined, 0.2);
  },
  explosion(): void {
    noise(0.6, 900, 0.3);
    tone(90, 0.5, 'sine', 0.22, 40);
  },
  deorbit(): void {
    noise(0.4, 620, 0.2);
    tone(150, 0.4, 'sine', 0.12, 62);
  },
  storm(): void {
    noise(1.2, 220, 0.2, 'lowpass');
    tone(55, 1.2, 'sine', 0.14, 46);
  },
  warn(): void {
    tone(660, 0.12, 'square', 0.1);
    tone(660, 0.12, 'square', 0.1, undefined, 0.16);
  },
  win(): void {
    tone(523, 0.15, 'triangle', 0.16);
    tone(659, 0.15, 'triangle', 0.16, undefined, 0.15);
    tone(784, 0.32, 'triangle', 0.16, undefined, 0.3);
  },
  lose(): void {
    tone(330, 0.25, 'triangle', 0.16, 277);
    tone(220, 0.4, 'triangle', 0.14, 165, 0.25);
  },
  kessler(): void {
    noise(1.5, 520, 0.42);
    tone(60, 1.2, 'sawtooth', 0.26, 30);
  },
};
