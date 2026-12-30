import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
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
  grad.addColorStop(0.45, 'rgba(209,250,229,0.65)');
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

export function AmbientDustParticles({
  count = 36,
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
        speed: 0.04 + Math.random() * 0.08,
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
      size: 0.11,
      transparent: true,
      opacity: 0.72,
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
        seed.x + Math.sin(t * 0.42 + seed.phase) * 0.1,
        seed.y + yOffset,
        seed.z,
      );
    });
    positionAttr.needsUpdate = true;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/**
 * Giroskop Kaca Kristal Akademik bersegmen halus (112 segmen) dengan kapsul satelit
 * glassmorphism interaktif yang mengelilingi lambang utama tanpa menabrak teks judul.
 */
export function FloatingAcademicNodes({
  isDark,
  playing,
  position = [0, 0, 0],
  scale = 1,
}: {
  isDark: boolean;
  playing: boolean;
  position?: [number, number, number];
  scale?: number;
}) {
  const outerRingRef = useRef<Group | null>(null);
  const innerRingRef = useRef<Group | null>(null);
  const [hoveredNode, setHoveredNode] = useState<number | null>(null);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    if (outerRingRef.current) {
      if (playing) {
        outerRingRef.current.rotation.z += dt * (hoveredNode !== null ? 0.36 : 0.2);
      }
      outerRingRef.current.rotation.x =
        0.58 + Math.sin(t * 0.55) * 0.07 - state.pointer.y * 0.15;
      outerRingRef.current.rotation.y = 0.22 + state.pointer.x * 0.18;
    }

    if (innerRingRef.current) {
      if (playing) {
        innerRingRef.current.rotation.z -= dt * 0.28;
      }
      innerRingRef.current.rotation.x = -0.52 + Math.cos(t * 0.48) * 0.06;
    }
  });

  const primaryGlow = isDark ? '#34d399' : '#6ee7b7';
  const secondaryGlow = isDark ? '#38bdf8' : '#7dd3fc';

  return (
    <group position={position} scale={scale}>
      {/* Selubung Bola Kaca Pembias Halus di Pusat Giroskop */}
      <mesh>
        <sphereGeometry args={[0.76, 36, 36]} />
        <meshPhysicalMaterial
          color={isDark ? '#064e3b' : '#ecfdf5'}
          roughness={0.08}
          metalness={0.04}
          clearcoat={1}
          clearcoatRoughness={0.06}
          iridescence={0.55}
          transparent
          opacity={isDark ? 0.16 : 0.2}
          depthWrite={false}
        />
      </mesh>

      {/* Cincin Giroskop Utama Bersegmen Tinggi (Halus Tanpa Patahan Poligon) */}
      <group ref={outerRingRef} rotation={[0.58, 0.22, 0]}>
        <mesh>
          <torusGeometry args={[1.05, 0.015, 24, 112]} />
          <meshPhysicalMaterial
            color="#a7f3d0"
            emissive={primaryGlow}
            emissiveIntensity={0.42}
            roughness={0.1}
            clearcoat={1}
            transparent
            opacity={0.82}
          />
        </mesh>

        {/* Satelit Kristal 1: Presensi */}
        <group
          position={[1.05, 0, 0]}
          scale={hoveredNode === 0 ? 1.25 : 1}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHoveredNode(0);
          }}
          onPointerOut={() => setHoveredNode(null)}
        >
          <RoundedBox args={[0.16, 0.16, 0.16]} radius={0.04} smoothness={4}>
            <meshPhysicalMaterial
              color="#6ee7b7"
              emissive="#10b981"
              emissiveIntensity={hoveredNode === 0 ? 0.85 : 0.45}
              roughness={0.06}
              clearcoat={1}
              iridescence={0.6}
              transparent
              opacity={0.9}
            />
          </RoundedBox>
        </group>

        {/* Satelit Kristal 2: Nilai & Evaluasi */}
        <group
          position={[-1.05, 0, 0]}
          scale={hoveredNode === 1 ? 1.25 : 1}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHoveredNode(1);
          }}
          onPointerOut={() => setHoveredNode(null)}
        >
          <mesh>
            <dodecahedronGeometry args={[0.1, 0]} />
            <meshPhysicalMaterial
              color="#fde68a"
              emissive="#f59e0b"
              emissiveIntensity={hoveredNode === 1 ? 0.85 : 0.45}
              roughness={0.08}
              clearcoat={1}
              iridescence={0.5}
            />
          </mesh>
        </group>
      </group>

      {/* Cincin Giroskop Kedua Berlawanan Arah (Aksen Safir-Emas) */}
      <group ref={innerRingRef} rotation={[-0.52, -0.38, 0.4]}>
        <mesh>
          <torusGeometry args={[0.88, 0.011, 20, 96]} />
          <meshPhysicalMaterial
            color="#bae6fd"
            emissive={secondaryGlow}
            emissiveIntensity={0.35}
            roughness={0.12}
            clearcoat={1}
            transparent
            opacity={0.68}
          />
        </mesh>

        <mesh position={[0, 0.88, 0]}>
          <sphereGeometry args={[0.065, 20, 20]} />
          <meshPhysicalMaterial
            color="#e0f2fe"
            emissive="#38bdf8"
            emissiveIntensity={0.6}
            roughness={0.05}
            clearcoat={1}
          />
        </mesh>
      </group>
    </group>
  );
}
