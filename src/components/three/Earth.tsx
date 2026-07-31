import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  generateCloudTexture,
  generateEarthTexture,
} from '../../utils/textures';
import { simEngine } from '../../store/simulationStore';

const CLOUD_SPEED = 0.012;

export function Earth() {
  const earthTex = useMemo(() => generateEarthTexture(), []);
  const cloudTex = useMemo(() => generateCloudTexture(), []);
  const earthRef = useRef<THREE.Mesh>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);
  const atmosMatRef = useRef<THREE.ShaderMaterial>(null);

  const atmosphereMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uSunDir: { value: new THREE.Vector3(0.6, 0.35, 0.7).normalize() },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        // Back-side additive shell: Rayleigh-style rim glow that brightens on
        // the sunlit limb and faintly wraps into the night side.
        fragmentShader: `
          uniform vec3 uSunDir;
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            vec3 n = normalize(vNormal);
            vec3 v = normalize(vView);
            float NdotV = max(dot(n, v), 0.0);
            float NdotL = dot(n, uSunDir);
            float rim = pow(1.0 - NdotV, 2.6);
            float halo = pow(0.68 - min(NdotV, 0.68), 2.8) * 0.45;
            float glow = rim * (0.5 + 0.5 * max(NdotL, 0.0)) + halo;
            vec3 deep = vec3(0.08, 0.26, 0.85);
            vec3 bright = vec3(0.34, 0.66, 1.0);
            vec3 col = mix(deep, bright, clamp(NdotL * 0.5 + 0.5, 0.0, 1.0));
            gl_FragColor = vec4(col * glow, 1.0);
          }
        `,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  useFrame((_, delta) => {
    if (earthRef.current) earthRef.current.rotation.y += delta * 0.02;
    if (cloudsRef.current) cloudsRef.current.rotation.y += delta * CLOUD_SPEED;
    const mat = atmosMatRef.current;
    if (mat) {
      const d = simEngine.power.sunDir;
      (mat.uniforms.uSunDir.value as THREE.Vector3).set(d.x, d.y, d.z);
    }
  });

  return (
    <group>
      <mesh ref={earthRef}>
        <sphereGeometry args={[1, 64, 64]} />
        <meshStandardMaterial map={earthTex} roughness={0.92} metalness={0} />
      </mesh>
      <mesh ref={cloudsRef}>
        <sphereGeometry args={[1.013, 48, 48]} />
        <meshStandardMaterial
          map={cloudTex}
          transparent
          opacity={0.75}
          depthWrite={false}
        />
      </mesh>
      <mesh material={atmosphereMat}>
        <sphereGeometry args={[1, 48, 48]} />
      </mesh>
    </group>
  );
}
