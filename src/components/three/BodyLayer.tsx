import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SCENE_SCALE } from '../../simulation/engine';
import {
  FLAG_ALIVE,
  FLAG_STATION,
  FLAG_TOWED,
  FLAG_TYPE_MASK,
  FLAG_TYPE_SHIFT,
} from '../../simulation/workerProtocol';
import { simEngine } from '../../store/simulationStore';
import { useSimStore } from '../../store/simulationStore';

const DEBRIS_MAX = 4096;
const SAT_MAX = 256;

const DEBRIS_COLOR = new THREE.Color('#ff7a3d');
const SAT_COLOR = new THREE.Color('#39ffa0');
const DERELICT_COLOR = new THREE.Color('#ffb347');
const STATION_COLOR = new THREE.Color('#b18cff');
const TOWED_COLOR = new THREE.Color('#35d0ff');

// Earth render radius is 1.0 (clouds at 1.013); add margin for the atmosphere shell.
const OCCLUDER_R = 1.06;
const OCCLUDER_R2 = OCCLUDER_R * OCCLUDER_R;

export function BodyLayer() {
  const debrisRef = useRef<THREE.InstancedMesh>(null);
  const satRef = useRef<THREE.InstancedMesh>(null);
  const markerRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const selectedId = useSimStore((s) => s.selectedId);

  const debrisGeom = useMemo(() => new THREE.IcosahedronGeometry(0.014, 0), []);
  const satGeom = useMemo(() => new THREE.OctahedronGeometry(0.042, 0), []);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        roughness: 0.35,
        metalness: 0.35,
        emissive: new THREE.Color('#222222'),
      }),
    [],
  );
  const markerGeom = useMemo(() => new THREE.RingGeometry(0.06, 0.075, 48), []);

  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const camPos = useMemo(() => new THREE.Vector3(), []);
  const camForward = useMemo(() => new THREE.Vector3(), []);
  const toBody = useMemo(() => new THREE.Vector3(), []);
  const lastVersion = useRef(-1);

  useFrame((state) => {
    const debris = debrisRef.current;
    const sats = satRef.current;
    if (!debris || !sats) return;

    const camera = state.camera;
    camera.getWorldPosition(camPos);
    camera.getWorldDirection(camForward);
    const camLenSq = camPos.lengthSq();

    const isCulled = (x: number, y: number, z: number): boolean => {
      const to = toBody.set(x - camPos.x, y - camPos.y, z - camPos.z);
      const toLenSq = to.lengthSq();
      if (toLenSq < 1e-10) return false;
      if (to.dot(camForward) <= 0) return true;
      const inv = 1 / Math.sqrt(toLenSq);
      const b = camPos.x * to.x * inv + camPos.y * to.y * inv + camPos.z * to.z * inv;
      if (b > 0) {
        const d2 = camLenSq - b * b;
        if (d2 < OCCLUDER_R2 && b - Math.sqrt(OCCLUDER_R2 - d2) < Math.sqrt(toLenSq)) {
          return true;
        }
      }
      return false;
    };

    const r = simEngine.render;
    const { positions, flags, count } = r;

    // Stable slots: every alive body keeps its scan position, so instance colors
    // (updated only when the full mirror refreshes) stay aligned. Culled bodies
    // keep their stale matrix (hidden behind the Earth or off-screen).
    let d = 0;
    let s = 0;
    for (let i = 0; i < count; i++) {
      const f = flags[i];
      if (!(f & FLAG_ALIVE)) continue;
      const type = (f & FLAG_TYPE_MASK) >> FLAG_TYPE_SHIFT;
      if (type === 0) {
        if (d >= DEBRIS_MAX) {
          d++;
          continue;
        }
        if (!isCulled(positions[i * 3] * SCENE_SCALE, positions[i * 3 + 1] * SCENE_SCALE, positions[i * 3 + 2] * SCENE_SCALE)) {
          matrix.makeTranslation(
            positions[i * 3] * SCENE_SCALE,
            positions[i * 3 + 1] * SCENE_SCALE,
            positions[i * 3 + 2] * SCENE_SCALE,
          );
          debris.setMatrixAt(d, matrix);
        }
        d++;
      } else {
        if (s >= SAT_MAX) {
          s++;
          continue;
        }
        if (!isCulled(positions[i * 3] * SCENE_SCALE, positions[i * 3 + 1] * SCENE_SCALE, positions[i * 3 + 2] * SCENE_SCALE)) {
          matrix.makeTranslation(
            positions[i * 3] * SCENE_SCALE,
            positions[i * 3 + 1] * SCENE_SCALE,
            positions[i * 3 + 2] * SCENE_SCALE,
          );
          sats.setMatrixAt(s, matrix);
        }
        s++;
      }
    }
    debris.count = Math.min(d, DEBRIS_MAX);
    sats.count = Math.min(s, SAT_MAX);
    debris.instanceMatrix.needsUpdate = true;
    sats.instanceMatrix.needsUpdate = true;

    // Instance colors only change when the full-state mirror refreshes.
    if (simEngine.fullVersion !== lastVersion.current) {
      lastVersion.current = simEngine.fullVersion;
      d = 0;
      s = 0;
      for (let i = 0; i < count; i++) {
        const f = flags[i];
        if (!(f & FLAG_ALIVE)) continue;
        const type = (f & FLAG_TYPE_MASK) >> FLAG_TYPE_SHIFT;
        if (type === 0) {
          if (d >= DEBRIS_MAX) {
            d++;
            continue;
          }
          debris.setColorAt(d, DEBRIS_COLOR);
          d++;
        } else {
          if (s >= SAT_MAX) {
            s++;
            continue;
          }
          if (f & FLAG_STATION) color.copy(STATION_COLOR);
          else if (f & FLAG_TOWED) color.copy(TOWED_COLOR);
          else if (type === 1) color.copy(SAT_COLOR);
          else color.copy(DERELICT_COLOR);
          sats.setColorAt(s, color);
          s++;
        }
      }
      if (debris.instanceColor) debris.instanceColor.needsUpdate = true;
      if (sats.instanceColor) sats.instanceColor.needsUpdate = true;
    }

    const marker = markerRef.current;
    if (marker) {
      const sel = selectedId ? simEngine.bodyIndex.get(selectedId) : undefined;
      if (sel && sel.renderSlot !== undefined && sel.renderSlot < count) {
        const slot = sel.renderSlot;
        if (flags[slot] & FLAG_ALIVE) {
          marker.visible = true;
          marker.position.set(
            positions[slot * 3] * SCENE_SCALE,
            positions[slot * 3 + 1] * SCENE_SCALE,
            positions[slot * 3 + 2] * SCENE_SCALE,
          );
          const t = performance.now() / 1000;
          const pulse = 1 + Math.sin(t * 4) * 0.15;
          marker.scale.setScalar(pulse);
          if (ringMatRef.current) {
            ringMatRef.current.opacity = 0.7 + Math.sin(t * 4) * 0.3;
          }
        } else {
          marker.visible = false;
        }
      } else {
        marker.visible = false;
      }
    }
  });

  return (
    <>
      <instancedMesh
        ref={debrisRef}
        args={[debrisGeom, material, DEBRIS_MAX]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={satRef}
        args={[satGeom, material, SAT_MAX]}
        frustumCulled={false}
      />
      <mesh ref={markerRef} visible={false} geometry={markerGeom}>
        <meshBasicMaterial
          ref={ringMatRef}
          color="#35d0ff"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}
