import * as THREE from 'three';

const SEED = 20260731;
let state = SEED;
function rnd(): number {
  state = (state * 1664525 + 1013904223) >>> 0;
  return state / 0xffffffff;
}

function makeNoise2D() {
  const grid: number[][] = [];
  for (let x = 0; x < 256; x++) {
    grid[x] = [];
    for (let y = 0; y < 256; y++) {
      grid[x][y] = rnd();
    }
  }
  const smooth = (v: number) => v * v * (3 - 2 * v);
  const at = (x: number, y: number) => {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = smooth(x - Math.floor(x));
    const yf = smooth(y - Math.floor(y));
    const a = grid[xi][yi];
    const b = grid[(xi + 1) & 255][yi];
    const c = grid[xi][(yi + 1) & 255];
    const d = grid[(xi + 1) & 255][(yi + 1) & 255];
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  return (u: number, v: number, octaves: number) => {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    let total = 0;
    for (let o = 0; o < octaves; o++) {
      sum += at(u * freq, v * freq) * amp;
      total += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / total;
  };
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  return [canvas, ctx];
}

const ocean = [12, 34, 66];
const shallow = [24, 64, 105];
const coast = [36, 86, 120];
const lowland = [52, 94, 52];
const highland = [96, 122, 66];
const mountain = [122, 112, 88];
const ice = [232, 240, 250];
const cloud = [255, 255, 255];

function mix(a: number[], b: number[], t: number): number[] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function generateEarthTexture(): THREE.Texture {
  const [canvas, ctx] = createCanvas(1024, 512);
  const img = ctx.createImageData(1024, 512);
  const noise = makeNoise2D();
  const data = img.data;

  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 1024; x++) {
      const u = x / 1024;
      const v = y / 512;
      const lat = (v - 0.5) * Math.PI;

      const n = noise(u, v, 5);
      const detail = noise(u * 3 + 7.3, v * 3 + 1.7, 4);

      const iceTop = Math.cos(Math.min(lat, Math.PI / 2));
      const polar = Math.pow(Math.max(0, iceTop), 4);

      const equatorWarm = 1 - Math.min(1, Math.abs(lat) * 1.2);

      let color: number[];
      let land = n * 0.72 + detail * 0.18 + polar * 0.35;
      land = Math.min(1, Math.max(0, land));

      if (land < 0.44) {
        const t = (land - 0.38) / 0.06;
        color = mix(ocean, shallow, Math.max(0, Math.min(1, t)));
      } else if (land < 0.5) {
        color = mix(shallow, coast, (land - 0.44) / 0.06);
      } else if (land < 0.62) {
        color = mix(coast, lowland, (land - 0.5) / 0.12);
      } else if (land < 0.76) {
        color = mix(lowland, highland, (land - 0.62) / 0.14);
      } else if (land < 0.86) {
        color = mix(highland, mountain, (land - 0.76) / 0.1);
      } else {
        color = mountain;
      }

      const desertness = Math.pow(1 - equatorWarm, 1.4) * Math.max(0, land - 0.5) * 3;
      color = mix(color, [172, 132, 82], Math.min(0.9, Math.max(0, desertness)));

      const veg = equatorWarm * Math.max(0, land - 0.5) * 1.4;
      color = mix(color, [38, 88, 46], Math.min(0.85, Math.max(0, veg)));

      color = mix(color, ice, Math.min(1, polar * (0.5 + land * 0.5)));

      if (polar > 0.85 && land > 0.45) color = ice;

      const i = (y * 1024 + x) * 4;
      data[i] = color[0];
      data[i + 1] = color[1];
      data[i + 2] = color[2];
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function generateCloudTexture(): THREE.Texture {
  const [canvas, ctx] = createCanvas(1024, 512);
  const img = ctx.createImageData(1024, 512);
  const noise = makeNoise2D();
  const data = img.data;

  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 1024; x++) {
      const u = x / 1024;
      const v = y / 512;
      const n1 = noise(u, v, 4);
      const n2 = noise(u * 4 + 13.7, v * 4 + 5.1, 3);
      const n = n1 * 0.62 + n2 * 0.38;
      const a = n > 0.58 ? Math.min(1, (n - 0.58) * 4) : 0;
      const i = (y * 1024 + x) * 4;
      data[i] = cloud[0];
      data[i + 1] = cloud[1];
      data[i + 2] = cloud[2];
      data[i + 3] = Math.floor(a * 210);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function generateGlowTexture(): THREE.Texture {
  const [canvas, ctx] = createCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function generateNightTexture(): THREE.Texture {
  const [canvas, ctx] = createCanvas(1024, 512);
  const img = ctx.createImageData(1024, 512);
  const noise = makeNoise2D();
  const data = img.data;

  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 1024; x++) {
      const u = x / 1024;
      const v = y / 512;
      const n = noise(u, v, 5);
      const land = Math.min(1, Math.max(0, n * 0.72 + noise(u * 3 + 7.3, v * 3 + 1.7, 4) * 0.18));
      const isLand = land > 0.5;
      const i = (y * 1024 + x) * 4;
      data[i] = 4;
      data[i + 1] = 5;
      data[i + 2] = 12;
      data[i + 3] = 255;
      if (isLand && rnd() < land * 0.04) {
        const c = 90 + rnd() * 165;
        data[i] = Math.min(255, c + 40);
        data[i + 1] = Math.min(255, c + 20);
        data[i + 2] = c;
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
