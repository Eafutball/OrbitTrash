import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { simEngine } from '../../store/simulationStore';
import { useSimStore } from '../../store/simulationStore';
import { joystick } from '../../utils/joystick';
import { generateGlowTexture } from '../../utils/textures';
import { Earth } from './Earth';
import { OrbitRings } from './OrbitRings';
import { BodyLayer } from './BodyLayer';
import { Effects } from './Effects';

const RAYCASTER = new THREE.Raycaster();
const ORIGIN = new THREE.Vector3(0, 0, 0);

export function Scene() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const controlsRef = useRef<any>(null);
  const glowTex = useMemo(() => generateGlowTexture(), []);
  const sunRef = useRef<THREE.Sprite>(null);

  useEffect(() => {
    const el = gl.domElement;
    let downPos: { x: number; y: number } | null = null;

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!downPos) return;
      const dx = e.clientX - downPos.x;
      const dy = e.clientY - downPos.y;
      downPos = null;
      if (dx * dx + dy * dy > 36) return;

      const rect = el.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      RAYCASTER.setFromCamera(ndc, camera);
      const hit = simEngine.raycast(
        {
          x: RAYCASTER.ray.origin.x,
          y: RAYCASTER.ray.origin.y,
          z: RAYCASTER.ray.origin.z,
        },
        {
          x: RAYCASTER.ray.direction.x,
          y: RAYCASTER.ray.direction.y,
          z: RAYCASTER.ray.direction.z,
        },
      );

      const { activeTool } = useSimStore.getState();
      if (hit) {
        if (activeTool) {
          const res = simEngine.deployTool(activeTool, hit.id);
          if (!res.ok) {
            useSimStore.getState().pushEvent({
              id: Date.now(),
              kind: 'NOTICE',
              message: res.reason ?? 'Cannot deploy tool.',
              severity: 'warning',
              time: simEngine.mission.elapsed,
            });
          }
        } else {
          useSimStore.getState().select(hit.id);
        }
      } else if (!activeTool) {
        useSimStore.getState().select(null);
      }
    };

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointerup', onPointerUp);
    return () => {
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointerup', onPointerUp);
    };
  }, [gl, camera]);

  const spherical = useMemo(() => new THREE.Spherical(), []);

  useFrame((_, delta) => {
    simEngine.step(delta);

    const sun = sunRef.current;
    if (sun) {
      const d = simEngine.power.sunDir;
      sun.position.set(d.x * 5, d.y * 5, d.z * 5);
    }

    if (joystick.active && controlsRef.current) {
      controlsRef.current.enabled = false;
      spherical.setFromVector3(camera.position);
      spherical.theta -= joystick.x * delta * 1.8;
      spherical.phi -= joystick.y * delta * 1.2;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi, 0.15, Math.PI - 0.15);
      camera.position.setFromSpherical(spherical);
      camera.lookAt(ORIGIN);
    } else if (controlsRef.current) {
      controlsRef.current.enabled = true;
    }
  });

  const lights = useMemo(
    () => (
      <>
        <ambientLight intensity={0.5} />
        <directionalLight position={[6, 3, 4]} intensity={2.2} />
        <directionalLight position={[-6, -2, -4]} intensity={0.15} color="#4466ff" />
      </>
    ),
    [],
  );

  return (
    <>
      {lights}
      <Stars radius={70} depth={30} count={5000} factor={4} saturation={0} fade speed={0.6} />
      <Earth />
      <OrbitRings />
      <BodyLayer />
      <Effects />
      <sprite ref={sunRef}>
        <spriteMaterial
          map={glowTex}
          color="#fff3c4"
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </sprite>
      <OrbitControls
        ref={controlsRef}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.6}
        zoomSpeed={0.9}
        minDistance={1.35}
        maxDistance={60}
      />
    </>
  );
}
