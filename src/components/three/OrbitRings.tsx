import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { EARTH_RADIUS } from '../../simulation/engine';
import { simEngine } from '../../store/simulationStore';

const BANDS = [
  { key: 'leo', radius: (EARTH_RADIUS + 520) / EARTH_RADIUS, color: '#35d0ff' },
  { key: 'meo', radius: (EARTH_RADIUS + 20000) / EARTH_RADIUS, color: '#ffb347' },
  { key: 'geo', radius: (EARTH_RADIUS + 35786) / EARTH_RADIUS, color: '#39ffa0' },
];

export function OrbitRings() {
  const materials = useMemo(
    () =>
      BANDS.map(
        (b) =>
          new THREE.ShaderMaterial({
            uniforms: {
              uColor: { value: new THREE.Color(b.color) },
              uPulse: { value: 0 },
              uSpin: { value: 0 },
            },
            vertexShader: `
              varying vec3 vPos;
              void main() {
                vPos = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform vec3 uColor;
              uniform float uPulse;
              uniform float uSpin;
              varying vec3 vPos;
              void main() {
                float shimmer = 0.05 + 0.05 * sin(uSpin * 6.0 + vPos.x * 40.0);
                float alpha = clamp(0.22 + uPulse * 0.3 + shimmer, 0.0, 0.95);
                gl_FragColor = vec4(uColor, alpha);
              }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
      ),
    [],
  );

  useFrame((state) => {
    const storm = simEngine.stats.stormActive;
    for (let i = 0; i < materials.length; i++) {
      const u = materials[i].uniforms;
      u.uSpin.value = state.clock.elapsedTime + i;
      u.uPulse.value = storm ? 0.6 + 0.3 * Math.sin(state.clock.elapsedTime * 6) : 0;
    }
  });

  return (
    <group>
      {BANDS.map((band, i) => (
        <mesh key={band.key} rotation-x={Math.PI / 2} material={materials[i]}>
          <torusGeometry args={[band.radius, 0.0015, 8, 160]} />
        </mesh>
      ))}
    </group>
  );
}
