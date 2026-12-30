import { RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import type { Group, Mesh } from 'three';

/**
 * Model 3D Buku Riset / Kitab Akademik Terbuka (Open Hardcover Academic Book):
 * Sampul hardcover kulit zamrud/navy, punggung buku beraksen emas, blok halaman kertas gading
 * melengkung, serta pita pembatas buku merah-emas.
 */
export function OpenResearchBook3D({
  position = [0, 0, 0],
  scale = 1,
  coverColor = '#0f5132',
  playing = true,
  onClick,
}: {
  position?: [number, number, number];
  scale?: number;
  coverColor?: string;
  playing?: boolean;
  onClick?: () => void;
}) {
  const groupRef = useRef<Group | null>(null);
  const leftWingRef = useRef<Group | null>(null);
  const rightWingRef = useRef<Group | null>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const ease = 1 - Math.exp(-dt * 8);
    const targetOpen = hovered ? 0.16 : 0.28;

    if (leftWingRef.current) {
      leftWingRef.current.rotation.z += (-targetOpen - leftWingRef.current.rotation.z) * ease;
    }
    if (rightWingRef.current) {
      rightWingRef.current.rotation.z += (targetOpen - rightWingRef.current.rotation.z) * ease;
    }
    if (groupRef.current && playing) {
      groupRef.current.position.y =
        position[1] + Math.sin(state.clock.elapsedTime * 1.4) * 0.035;
    }
  });

  return (
    <group
      ref={groupRef}
      position={position}
      scale={scale}
      rotation={[0.26, -0.22, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        if (onClick && typeof document !== 'undefined') document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        if (typeof document !== 'undefined') document.body.style.cursor = '';
      }}
      onClick={(e) => {
        if (!onClick) return;
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Punggung Buku (Hardcover Spine) */}
      <mesh position={[0, -0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.075, 0.075, 1.06, 20]} />
        <meshStandardMaterial color={coverColor} roughness={0.42} metalness={0.18} />
      </mesh>
      {/* Pita Pembatas Emas di Tengah */}
      <mesh position={[0, 0.02, 0.34]} rotation={[0.15, 0, 0]}>
        <boxGeometry args={[0.045, 0.014, 0.62]} />
        <meshStandardMaterial
          color="#d97706"
          emissive="#b45309"
          emissiveIntensity={0.25}
          roughness={0.3}
          metalness={0.45}
        />
      </mesh>

      {/* Sayap Kiri: Sampul + Blok Halaman Gading */}
      <group ref={leftWingRef} position={[-0.03, 0, 0]} rotation={[0, 0, -0.28]}>
        <RoundedBox args={[0.78, 0.045, 1.06]} radius={0.012} smoothness={3} position={[-0.39, -0.035, 0]}>
          <meshStandardMaterial color={coverColor} roughness={0.4} metalness={0.15} />
        </RoundedBox>
        <RoundedBox args={[0.72, 0.095, 0.98]} radius={0.018} smoothness={3} position={[-0.37, 0.03, 0]}>
          <meshStandardMaterial color="#f6f1e4" roughness={0.78} metalness={0.02} />
        </RoundedBox>
        {/* Garis teks halaman simulasi */}
        {[-0.26, -0.1, 0.06, 0.22].map((zOff) => (
          <mesh key={zOff} position={[-0.37, 0.08, zOff]}>
            <boxGeometry args={[0.48, 0.004, 0.035]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.8} />
          </mesh>
        ))}
      </group>

      {/* Sayap Kanan: Sampul + Blok Halaman Gading */}
      <group ref={rightWingRef} position={[0.03, 0, 0]} rotation={[0, 0, 0.28]}>
        <RoundedBox args={[0.78, 0.045, 1.06]} radius={0.012} smoothness={3} position={[0.39, -0.035, 0]}>
          <meshStandardMaterial color={coverColor} roughness={0.4} metalness={0.15} />
        </RoundedBox>
        <RoundedBox args={[0.72, 0.095, 0.98]} radius={0.018} smoothness={3} position={[0.37, 0.03, 0]}>
          <meshStandardMaterial color="#faf6eb" roughness={0.78} metalness={0.02} />
        </RoundedBox>
        {[-0.26, -0.1, 0.06, 0.22].map((zOff) => (
          <mesh key={zOff} position={[0.37, 0.08, zOff]}>
            <boxGeometry args={[0.48, 0.004, 0.035]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.8} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * Model 3D Topi Toga Wisuda (Academic Mortarboard Cap):
 * Kopiah gelap beludru, papan bujur sangkar beveled, kancing kuningan, dan rumbai emas berayun.
 */
export function GraduationCap3D({
  position = [0, 0, 0],
  scale = 1,
  playing = true,
  onClick,
}: {
  position?: [number, number, number];
  scale?: number;
  playing?: boolean;
  onClick?: () => void;
}) {
  const rootRef = useRef<Group | null>(null);
  const tasselRef = useRef<Group | null>(null);
  const spinBoostRef = useRef(0);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    spinBoostRef.current = Math.max(0, spinBoostRef.current - dt * 2.5);

    if (rootRef.current) {
      if (playing || spinBoostRef.current > 0.01) {
        rootRef.current.rotation.y += dt * ((hovered ? 0.85 : 0.32) + spinBoostRef.current * 4.5);
        rootRef.current.position.y = position[1] + Math.sin(t * 1.6) * 0.055;
      }
      const targetScale = scale * (hovered ? 1.1 : 1);
      const ease = 1 - Math.exp(-dt * 8);
      rootRef.current.scale.setScalar(
        rootRef.current.scale.x + (targetScale - rootRef.current.scale.x) * ease,
      );
    }

    if (tasselRef.current && playing) {
      tasselRef.current.rotation.z = Math.sin(t * 2.6) * 0.14;
    }
  });

  return (
    <group
      ref={rootRef}
      position={position}
      scale={scale}
      rotation={[0.2, -0.35, -0.06]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        if (typeof document !== 'undefined') document.body.style.cursor = '';
      }}
      onClick={(e) => {
        e.stopPropagation();
        spinBoostRef.current = 1.15;
        onClick?.();
      }}
    >
      {/* Kopiah / Skullcap */}
      <mesh position={[0, -0.14, 0]}>
        <cylinderGeometry args={[0.36, 0.42, 0.28, 32]} />
        <meshStandardMaterial color="#181c24" roughness={0.55} metalness={0.18} />
      </mesh>
      {/* Pita Lingkar Emas Kopiah */}
      <mesh position={[0, -0.24, 0]}>
        <cylinderGeometry args={[0.425, 0.43, 0.04, 32]} />
        <meshStandardMaterial color="#d97706" roughness={0.28} metalness={0.72} />
      </mesh>

      {/* Papan Bujur Sangkar Mortarboard */}
      <RoundedBox
        args={[1.14, 0.065, 1.14]}
        radius={0.02}
        smoothness={4}
        position={[0, 0.03, 0]}
        rotation={[0, Math.PI / 4, 0]}
      >
        <meshPhysicalMaterial
          color="#1e293b"
          roughness={0.32}
          metalness={0.25}
          clearcoat={0.75}
          clearcoatRoughness={0.15}
        />
      </RoundedBox>

      {/* Kancing Emas Tengah */}
      <mesh position={[0, 0.075, 0]}>
        <cylinderGeometry args={[0.065, 0.07, 0.035, 20]} />
        <meshStandardMaterial
          color="#f59e0b"
          emissive="#b45309"
          emissiveIntensity={hovered ? 0.5 : 0.18}
          roughness={0.22}
          metalness={0.85}
        />
      </mesh>

      {/* Tali Rumbai Emas ke Sudut Kanan */}
      <mesh position={[0.32, 0.072, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.014, 0.014, 0.64, 12]} />
        <meshStandardMaterial color="#fbbf24" roughness={0.28} metalness={0.75} />
      </mesh>

      {/* Rumbai Emas Berayun (Tassel) */}
      <group ref={tasselRef} position={[0.64, 0.06, 0]}>
        <mesh position={[0, -0.18, 0]}>
          <cylinderGeometry args={[0.013, 0.013, 0.36, 12]} />
          <meshStandardMaterial color="#fbbf24" roughness={0.3} metalness={0.7} />
        </mesh>
        <mesh position={[0, -0.39, 0]}>
          <coneGeometry args={[0.055, 0.14, 16]} />
          <meshStandardMaterial
            color="#f59e0b"
            emissive="#d97706"
            emissiveIntensity={0.25}
            roughness={0.32}
            metalness={0.68}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Model 3D Atom Riset & Ilmu Pengetahuan (Bohr Scientific Research Atom):
 * Inti nukleus bercahaya + 3 lintasan orbit elips bersudut 60° (96 segmen halus) + elektron aktif.
 */
export function ResearchAtom3D({
  position = [0, 0, 0],
  scale = 1,
  accentColor = '#10b981',
  secondaryColor = '#38bdf8',
  playing = true,
  onClick,
  onHoverChange,
}: {
  position?: [number, number, number];
  scale?: number;
  accentColor?: string;
  secondaryColor?: string;
  playing?: boolean;
  onClick?: () => void;
  onHoverChange?: (hovered: boolean) => void;
}) {
  const rootRef = useRef<Group | null>(null);
  const e1Ref = useRef<Mesh | null>(null);
  const e2Ref = useRef<Mesh | null>(null);
  const e3Ref = useRef<Mesh | null>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const speed = hovered ? 2.1 : 1.15;

    if (rootRef.current && playing) {
      rootRef.current.rotation.y += dt * (hovered ? 0.65 : 0.25);
    }

    const r = 0.72;
    if (e1Ref.current && playing) {
      const a = t * speed;
      e1Ref.current.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
    }
    if (e2Ref.current && playing) {
      const a = t * speed + 2.1;
      e2Ref.current.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
    }
    if (e3Ref.current && playing) {
      const a = t * speed + 4.2;
      e3Ref.current.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
    }
  });

  const orbits: Array<{ rot: [number, number, number]; ref: typeof e1Ref; color: string }> = [
    { rot: [0.35, 0, 0], ref: e1Ref, color: accentColor },
    { rot: [0.35, Math.PI / 3, Math.PI / 3], ref: e2Ref, color: secondaryColor },
    { rot: [0.35, -Math.PI / 3, -Math.PI / 3], ref: e3Ref, color: '#f59e0b' },
  ];

  return (
    <group
      ref={rootRef}
      position={position}
      scale={scale * (hovered ? 1.08 : 1)}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        onHoverChange?.(true);
        if (onClick && typeof document !== 'undefined') document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        onHoverChange?.(false);
        if (typeof document !== 'undefined') document.body.style.cursor = '';
      }}
      onClick={(e) => {
        if (!onClick) return;
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Inti Nukleus Penelitian (Cluster Proton/Neutron) */}
      <group>
        <mesh position={[0, 0, 0]}>
          <sphereGeometry args={[0.14, 24, 24]} />
          <meshPhysicalMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={hovered ? 0.85 : 0.45}
            roughness={0.12}
            clearcoat={1}
          />
        </mesh>
        <mesh position={[0.09, 0.06, 0.04]}>
          <sphereGeometry args={[0.085, 18, 18]} />
          <meshPhysicalMaterial
            color="#fde68a"
            emissive="#f59e0b"
            emissiveIntensity={0.45}
            roughness={0.14}
            clearcoat={1}
          />
        </mesh>
        <mesh position={[-0.08, -0.05, 0.06]}>
          <sphereGeometry args={[0.08, 18, 18]} />
          <meshPhysicalMaterial
            color={secondaryColor}
            emissive={secondaryColor}
            emissiveIntensity={0.45}
            roughness={0.14}
            clearcoat={1}
          />
        </mesh>
      </group>

      {/* 3 Lintasan Orbit Elektron Riset Bersegmen Halus */}
      {orbits.map((orbit, idx) => (
        <group key={idx} rotation={orbit.rot}>
          <mesh>
            <torusGeometry args={[0.72, 0.015, 18, 96]} />
            <meshPhysicalMaterial
              color={orbit.color}
              emissive={orbit.color}
              emissiveIntensity={hovered ? 0.55 : 0.28}
              roughness={0.15}
              clearcoat={1}
              transparent
              opacity={0.82}
            />
          </mesh>
          <mesh ref={orbit.ref} position={[0.72, 0, 0]}>
            <sphereGeometry args={[0.058, 18, 18]} />
            <meshPhysicalMaterial
              color="#ffffff"
              emissive={orbit.color}
              emissiveIntensity={0.85}
              roughness={0.08}
              clearcoat={1}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Tumpukan 3 Buku Teks Universitas (Stacked Academic Textbooks) untuk dekorasi podium akademik.
 */
export function StackedTextbooks3D({
  position = [0, 0, 0],
  scale = 1,
}: {
  position?: [number, number, number];
  scale?: number;
}) {
  const books = [
    { y: 0.09, rot: 0.08, color: '#0f5132', w: 0.88, d: 0.66 },
    { y: 0.26, rot: -0.14, color: '#1e3a5f', w: 0.82, d: 0.62 },
    { y: 0.42, rot: 0.06, color: '#7c2d12', w: 0.76, d: 0.58 },
  ];

  return (
    <group position={position} scale={scale}>
      {books.map((book, idx) => (
        <group key={idx} position={[0, book.y, 0]} rotation={[0, book.rot, 0]}>
          {/* Sampul Buku */}
          <RoundedBox args={[book.w, 0.15, book.d]} radius={0.02} smoothness={3}>
            <meshStandardMaterial color={book.color} roughness={0.45} metalness={0.12} />
          </RoundedBox>
          {/* Sisi Halaman Kertas Gading */}
          <mesh position={[0.03, 0, 0]}>
            <boxGeometry args={[book.w - 0.04, 0.115, book.d - 0.06]} />
            <meshStandardMaterial color="#f5efe2" roughness={0.82} />
          </mesh>
          {/* Garis Emas Punggung Buku */}
          <mesh position={[-book.w / 2 - 0.002, 0, 0]}>
            <boxGeometry args={[0.008, 0.028, book.d * 0.75]} />
            <meshStandardMaterial color="#d97706" roughness={0.28} metalness={0.75} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
