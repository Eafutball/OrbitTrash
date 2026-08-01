import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SCENE_SCALE } from '../../simulation/engine';
import { FLAG_ALIVE, FLAG_SAIL } from '../../simulation/workerProtocol';
import { simEngine } from '../../store/simulationStore';
import { generateGlowTexture } from '../../utils/textures';

const TUG_MAX = 8;
const BEAM_MAX = 8;
const SAIL_MAX = 128;
const BOOM_MAX = 96;
const SWEEP_MAX = 4;

const UP = new THREE.Vector3(0, 1, 0);

export function Effects() {
  const glowTex = useMemo(() => generateGlowTexture(), []);
  const tugsRef = useRef<THREE.InstancedMesh>(null);
  const thrustersRef = useRef<THREE.InstancedMesh>(null);
  const beamsRef = useRef<THREE.InstancedMesh>(null);
  const sailsRef = useRef<THREE.InstancedMesh>(null);
  const boomsRef = useRef<THREE.InstancedMesh>(null);
  const sweepsRef = useRef<THREE.InstancedMesh>(null);

  const tugGeom = useMemo(() => new THREE.OctahedronGeometry(0.035, 0), []);
  const beamGeom = useMemo(() => new THREE.CylinderGeometry(0.006, 0.006, 1, 8), []);
  const sailGeom = useMemo(() => new THREE.OctahedronGeometry(0.075, 0), []);
  const planeGeom = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const sweepGeom = useMemo(() => new THREE.SphereGeometry(1, 24, 14), []);

  const tugMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#35d0ff',
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      }),
    [],
  );
  const glowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [glowTex],
  );
  const beamMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#5cffb0',
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  const sailMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#b8d8ff',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  const sweepMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#b18cff',
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const scale = useMemo(() => new THREE.Vector3(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    const tugs = tugsRef.current;
    const thrusters = thrustersRef.current;
    const beams = beamsRef.current;
    const sails = sailsRef.current;
    const booms = boomsRef.current;
    const sweeps = sweepsRef.current;
    if (!tugs || !thrusters || !beams || !sails || !booms || !sweeps) return;

    const now = performance.now() / 1000;
    const render = simEngine.render;

    // Tugs + thruster trails
    let t = 0;
    for (const tug of render.tugs) {
      if (t >= TUG_MAX) break;
      pos.set(
        tug.pos.x * SCENE_SCALE,
        tug.pos.y * SCENE_SCALE,
        tug.pos.z * SCENE_SCALE,
      );
      matrix.makeTranslation(pos.x, pos.y, pos.z);
      const bob = 1 + Math.sin(now * 6 + t) * 0.12;
      scale.setScalar(bob);
      matrix.scale(scale);
      tugs.setMatrixAt(t, matrix);
      tugs.setColorAt(t, tugMat.color);

      const sp = Math.hypot(tug.vel.x, tug.vel.y, tug.vel.z);
      if (sp > 0.01 && tug.fuel > 0) {
        dir.set(-tug.vel.x / sp, -tug.vel.y / sp, -tug.vel.z / sp);
        pos.addScaledVector(dir, 0.07);
        matrix.makeTranslation(pos.x, pos.y, pos.z);
        scale.set(0.09, 0.09, 0.09);
        matrix.scale(scale);
        thrusters.setMatrixAt(t, matrix);
        const pulse = 0.5 + Math.sin(now * 18 + t * 3) * 0.5;
        thrusters.setColorAt(t, color.setRGB(pulse, pulse * 0.9, 1));
      }
      t++;
    }
    tugs.count = Math.min(t, TUG_MAX);
    thrusters.count = Math.min(t, TUG_MAX);
    tugs.instanceMatrix.needsUpdate = true;
    thrusters.instanceMatrix.needsUpdate = true;
    if (tugs.instanceColor) tugs.instanceColor.needsUpdate = true;
    if (thrusters.instanceColor) thrusters.instanceColor.needsUpdate = true;

    // Tool capture beams (start/end precomputed by the physics worker)
    let bIdx = 0;
    for (const beam of render.beams) {
      if (bIdx >= BEAM_MAX) break;
      pos.set(
        (beam.start.x + beam.end.x) * 0.5 * SCENE_SCALE,
        (beam.start.y + beam.end.y) * 0.5 * SCENE_SCALE,
        (beam.start.z + beam.end.z) * 0.5 * SCENE_SCALE,
      );
      dir.set(
        (beam.end.x - beam.start.x) * SCENE_SCALE,
        (beam.end.y - beam.start.y) * SCENE_SCALE,
        (beam.end.z - beam.start.z) * SCENE_SCALE,
      );
      const len = dir.length();
      dir.normalize();
      quat.setFromUnitVectors(UP, dir);
      scale.set(1, len, 1);
      matrix.compose(pos, quat, scale);
      beams.setMatrixAt(bIdx, matrix);
      const fade = 1 - beam.t / beam.dur;
      beams.setColorAt(bIdx, color.setRGB(0.4 + fade * 0.4, 1, 0.85));
      bIdx++;
    }
    beams.count = Math.min(bIdx, BEAM_MAX);
    beams.instanceMatrix.needsUpdate = true;
    if (beams.instanceColor) beams.instanceColor.needsUpdate = true;

    // Drag sails (from dense flags + sailGrow lane)
    let sIdx = 0;
    const { positions, flags, sailGrow, count } = render;
    for (let i = 0; i < count; i++) {
      const f = flags[i];
      if (!(f & FLAG_ALIVE) || !(f & FLAG_SAIL)) continue;
      if (sIdx >= SAIL_MAX) break;
      pos.set(
        positions[i * 3] * SCENE_SCALE,
        positions[i * 3 + 1] * SCENE_SCALE,
        positions[i * 3 + 2] * SCENE_SCALE,
      );
      const growth = sailGrow[i];
      const s = 0.15 + growth * 1.6;
      scale.set(s, s * 0.35, s);
      matrix.makeTranslation(pos.x, pos.y, pos.z);
      matrix.scale(scale);
      sails.setMatrixAt(sIdx, matrix);
      sails.setColorAt(sIdx, color.setRGB(1 - growth * 0.25, 0.85, 1));
      sIdx++;
    }
    sails.count = Math.min(sIdx, SAIL_MAX);
    sails.instanceMatrix.needsUpdate = true;
    if (sails.instanceColor) sails.instanceColor.needsUpdate = true;

    // Explosions
    let eIdx = 0;
    for (const boom of render.explosions) {
      if (eIdx >= BOOM_MAX) break;
      const progress = boom.t / boom.dur;
      pos.set(
        boom.pos.x * SCENE_SCALE,
        boom.pos.y * SCENE_SCALE,
        boom.pos.z * SCENE_SCALE,
      );
      const size = boom.size * SCENE_SCALE * (0.6 + progress * 2.2);
      matrix.makeTranslation(pos.x, pos.y, pos.z);
      scale.set(size, size, size);
      matrix.scale(scale);
      booms.setMatrixAt(eIdx, matrix);
      const fade = 1 - progress;
      booms.setColorAt(eIdx, color.setRGB(fade, fade * 0.6, fade * 0.25));
      eIdx++;
    }
    booms.count = Math.min(eIdx, BOOM_MAX);
    booms.instanceMatrix.needsUpdate = true;
    if (booms.instanceColor) booms.instanceColor.needsUpdate = true;

    // Magnetic sweep fields
    let swIdx = 0;
    for (const sw of render.sweeps) {
      if (swIdx >= SWEEP_MAX) break;
      const progress = sw.dur > 0 ? sw.t / sw.dur : 0;
      pos.set(
        sw.pos.x * SCENE_SCALE,
        sw.pos.y * SCENE_SCALE,
        sw.pos.z * SCENE_SCALE,
      );
      const pulse = 1 + Math.sin(now * 3 + swIdx) * 0.03;
      const s = sw.radius * SCENE_SCALE * (0.8 + progress * 0.4) * pulse;
      matrix.makeTranslation(pos.x, pos.y, pos.z);
      scale.set(s, s, s);
      matrix.scale(scale);
      sweeps.setMatrixAt(swIdx, matrix);
      const life = 1 - progress;
      sweeps.setColorAt(swIdx, color.setRGB(0.7, 0.55, 1).multiplyScalar(0.7 + life * 0.3));
      swIdx++;
    }
    sweeps.count = Math.min(swIdx, SWEEP_MAX);
    sweeps.instanceMatrix.needsUpdate = true;
    if (sweeps.instanceColor) sweeps.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={tugsRef} args={[tugGeom, tugMat, TUG_MAX]} frustumCulled={false} />
      <instancedMesh ref={thrustersRef} args={[planeGeom, glowMat, TUG_MAX]} frustumCulled={false} />
      <instancedMesh ref={beamsRef} args={[beamGeom, beamMat, BEAM_MAX]} frustumCulled={false} />
      <instancedMesh ref={sailsRef} args={[sailGeom, sailMat, SAIL_MAX]} frustumCulled={false} />
      <instancedMesh ref={boomsRef} args={[planeGeom, glowMat, BOOM_MAX]} frustumCulled={false} />
      <instancedMesh ref={sweepsRef} args={[sweepGeom, sweepMat, SWEEP_MAX]} frustumCulled={false} />
    </>
  );
}
