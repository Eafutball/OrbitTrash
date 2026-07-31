import type { Vec3 } from '../types';

export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });

export const copyVec = (out: Vec3, a: Vec3): Vec3 => {
  out.x = a.x;
  out.y = a.y;
  out.z = a.z;
  return out;
};

export const setVec = (out: Vec3, x: number, y: number, z: number): Vec3 => {
  out.x = x;
  out.y = y;
  out.z = z;
  return out;
};

export const addScaled = (out: Vec3, a: Vec3, b: Vec3, s: number): Vec3 => {
  out.x = a.x + b.x * s;
  out.y = a.y + b.y * s;
  out.z = a.z + b.z * s;
  return out;
};

export const scaleVec = (out: Vec3, s: number): Vec3 => {
  out.x *= s;
  out.y *= s;
  out.z *= s;
  return out;
};

export const dot = (a: Vec3, b: Vec3): number =>
  a.x * b.x + a.y * b.y + a.z * b.z;

export const cross = (out: Vec3, a: Vec3, b: Vec3): Vec3 => {
  out.x = a.y * b.z - a.z * b.y;
  out.y = a.z * b.x - a.x * b.z;
  out.z = a.x * b.y - a.y * b.x;
  return out;
};

export const length = (a: Vec3): number =>
  Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);

export const normalize = (out: Vec3): Vec3 => {
  const l = length(out);
  if (l < 1e-12) return out;
  out.x /= l;
  out.y /= l;
  out.z /= l;
  return out;
};

export const sub = (out: Vec3, a: Vec3, b: Vec3): Vec3 => {
  out.x = a.x - b.x;
  out.y = a.y - b.y;
  out.z = a.z - b.z;
  return out;
};

export const add = (out: Vec3, a: Vec3, b: Vec3): Vec3 => {
  out.x = a.x + b.x;
  out.y = a.y + b.y;
  out.z = a.z + b.z;
  return out;
};

export const dist = (a: Vec3, b: Vec3): number => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
};

export const distSq = (a: Vec3, b: Vec3): number => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
};

/**
 * Minimum distance between two segments (clamp values stay in [0,1]).
 */
export function segmentDistance(
  p1: Vec3,
  p2: Vec3,
  q1: Vec3,
  q2: Vec3,
): number {
  const d1 = { x: p2.x - p1.x, y: p2.y - p1.y, z: p2.z - p1.z };
  const d2 = { x: q2.x - q1.x, y: q2.y - q1.y, z: q2.z - q1.z };
  const r = { x: p1.x - q1.x, y: p1.y - q1.y, z: p1.z - q1.z };

  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);

  if (a <= 1e-12 && e <= 1e-12) return dist(p1, q1);
  if (a <= 1e-12) {
    const t = Math.min(1, Math.max(0, f / e));
    const q = {
      x: q1.x + d2.x * t,
      y: q1.y + d2.y * t,
      z: q1.z + d2.z * t,
    };
    return dist(p1, q);
  }

  const c = dot(d1, r);
  let s = 0;
  if (e <= 1e-12) {
    s = Math.min(1, Math.max(0, -c / a));
    const p = {
      x: p1.x + d1.x * s,
      y: p1.y + d1.y * s,
      z: p1.z + d1.z * s,
    };
    return dist(p, q1);
  }

  const b = dot(d1, d2);
  const denom = a * e - b * b;
  s = Math.min(1, Math.max(0, (b * f - c * e) / (Math.abs(denom) || 1e-12)));
  const t = Math.min(1, Math.max(0, (b * s + f) / e));
  const cp1 = {
    x: p1.x + d1.x * s,
    y: p1.y + d1.y * s,
    z: p1.z + d1.z * s,
  };
  const cq1 = {
    x: q1.x + d2.x * t,
    y: q1.y + d2.y * t,
    z: q1.z + d2.z * t,
  };
  return dist(cp1, cq1);
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function randInt(min: number, max: number): number {
  return Math.floor(rand(min, max + 1));
}

export function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

export function formatSimTime(simSeconds: number): string {
  const s = Math.max(0, Math.floor(simSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (v: number) => String(v).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
