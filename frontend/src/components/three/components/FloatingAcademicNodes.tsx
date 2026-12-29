import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Group,
  PointsMaterial,
} from 'three';

function createSoftParticleTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const sprite = document.createElement('canvas');
  sprite.width = 32;
  sprite.height = 32;
  const ctx = sprite.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  return new CanvasTexture(sprite);
}

export interface AmbientDustParticlesProps {
  count?: number;
  width?: number;
  height?: number;
  depth?: number;
  yOffset?: number;
  color?: string;
  playing?: boolean;
}

/**
 * Partikel cahaya halus yang bergerak naik perlahan (modernisasi addDust dari scenes/stage.js)
 * dengan pembersihan penuh BufferGeometry, PointsMaterial, dan CanvasTexture saat unmount.
 */
export function AmbientDustParticles({
  count = 72,
  width = 8,
  height = 4.4,
  depth = 4,
  yOffset = 0,
  color = '#bfeeda',
  playing = true,
}: AmbientDustParticlesProps) {
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * width,
        y: Math.random() * height,
        z: (Math.random() - 0.5) * depth,
        speed: 0.05 + Math.random() * 0.11,
        phase: Math.random() * Math.PI * 2,
      })),
    [count, width, height, depth],
  );

  const { geometry, positionAttr } = useMemo(() => {
    const arr = new Float32Array(count * 3);
    seeds.forEach((s, idx) => {
      arr[idx * 3] = s.x;
      arr[idx * 3 + 1] = s.y + yOffset;
      arr[idx * 3 + 2] = s.z;
    });
    const attr = new BufferAttribute(arr, 3);
    const geom = new BufferGeometry();
    geom.setAttribute('position', attr);
    return { geometry: geom, positionAttr: attr };
  }, [count, seeds, yOffset]);

  const material = useMemo(() => {
    const map = createSoftParticleTexture();
    return new PointsMaterial({
      color,
      map,
      size: 0.14,
      transparent: true,
      opacity: 0.82,
      toneMapped: false,
      depthWrite: false,
    });
  }, [color]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, delta) => {
    if (!playing) return;
    const t = state.clock.elapsedTime;
    const clampedDelta = Math.min(delta, 0.05);
    seeds.forEach((seed, idx) => {
      seed.y = (seed.y + seed.speed * clampedDelta) % height;
      positionAttr.setXYZ(
        idx,
        seed.x + Math.sin(t * 0.42 + seed.phase) * 0.12,
        seed.y + yOffset,
        seed.z,
      );
    });
    positionAttr.needsUpdate = true;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/**
 * Struktur geometris akademik melayang pada latar Login 3D (cincin orbit data & simpul kristal).
 */
export function FloatingAcademicNodes({
  isDark,
  playing,
}: {
  isDark: boolean;
  playing: boolean;
}) {
  const orbitGroupRef = useRef<Group | null>(null);

  useFrame((state, delta) => {
    if (!playing || !orbitGroupRef.current) return;
    orbitGroupRef.current.rotation.z += delta * 0.18;
    orbitGroupRef.current.rotation.x =
      0.65 + Math.sin(state.clock.elapsedTime * 0.5) * 0.08;
  });

  const ringColor = isDark ? '#34d399' : '#6ee7b7';
  const nodeColor = isDark ? '#a7f3d0' : '#d1fae5';

  return (
    <group position={[1.45, 0.65, -0.4]}>
      <group ref={orbitGroupRef} rotation={[0.65, 0.2, 0]}>
        <mesh>
          <torusGeometry args={[1.18, 0.016, 12, 48]} />
          <meshStandardMaterial
            color={ringColor}
            emissive={ringColor}
            emissiveIntensity={0.35}
            transparent
            opacity={0.72}
          />
        </mesh>

        <mesh position={[1.18, 0, 0]}>
          <octahedronGeometry args={[0.09, 0]} />
          <meshStandardMaterial
            color={nodeColor}
            emissive={ringColor}
            emissiveIntensity={0.45}
            roughness={0.2}
          />
        </mesh>

        <mesh position={[-1.18, 0, 0]}>
          <icosahedronGeometry args={[0.075, 0]} />
          <meshStandardMaterial
            color="#fde68a"
            emissive="#f59e0b"
            emissiveIntensity={0.35}
            roughness={0.25}
          />
        </mesh>
      </group>
    </group>
  );
}
