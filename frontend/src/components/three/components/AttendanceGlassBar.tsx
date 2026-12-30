import { Html, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import type { Group, MeshPhysicalMaterial } from 'three';
import { formatPercent } from '@/utils/format';
import type { ComputedAttendanceBar3D } from '../utils/attendanceSceneMath';

export interface AttendanceGlassBarProps {
  bar: ComputedAttendanceBar3D;
  index: number;
  totalBars: number;
  playing: boolean;
  instantGrowth: boolean;
  onHoverChange: (bar: ComputedAttendanceBar3D | null) => void;
  onSelect: (bar: ComputedAttendanceBar3D) => void;
}

/**
 * Pilar kaca kristal beveled (RoundedBox + MeshPhysicalMaterial + inti cahaya internal)
 * dengan animasi pegas saat di-hover dan cincin cahaya interaktif di lantai podium.
 */
export function AttendanceGlassBar({
  bar,
  index,
  totalBars,
  playing,
  instantGrowth,
  onHoverChange,
  onSelect,
}: AttendanceGlassBarProps) {
  const outerRef = useRef<Group | null>(null);
  const barGroupRef = useRef<Group | null>(null);
  const materialRef = useRef<MeshPhysicalMaterial | null>(null);
  const grownRef = useRef(instantGrowth ? 1 : 0);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.cursor = '';
      }
    };
  }, []);

  useFrame((state, delta) => {
    const grp = barGroupRef.current;
    const mat = materialRef.current;
    const outer = outerRef.current;
    if (!grp || !mat || !outer) return;

    const clampedDelta = Math.min(delta, 0.05);
    grownRef.current = instantGrowth
      ? 1
      : Math.min(1, grownRef.current + clampedDelta / 0.85);

    const share = Math.max(
      0,
      Math.min(1, grownRef.current * 1.5 - (index * 0.5) / Math.max(totalBars, 1)),
    );
    const easedHeight = Math.max(0.06, bar.targetHeight * (1 - (1 - share) ** 3));
    grp.scale.y = easedHeight;
    grp.position.y = easedHeight / 2;

    // Elevasi pegas halus saat di-hover
    const targetLift = hovered ? 0.09 : 0;
    const ease = 1 - Math.exp(-clampedDelta * 10);
    outer.position.y += (targetLift - outer.position.y) * ease;

    mat.opacity = hovered ? 0.92 : 0.72;

    if (playing) {
      const clock = state.clock.elapsedTime;
      const wave = ((clock % 6.5) / 6.5) * (totalBars + 6) - 3 - index;
      mat.emissiveIntensity =
        (hovered ? 0.52 : 0.14) + 0.34 * Math.exp(-wave * wave * 0.65);
    } else {
      mat.emissiveIntensity = hovered ? 0.5 : 0.14;
    }
  });

  const compactLabel = totalBars >= 9;

  return (
    <group ref={outerRef} position={[bar.xPosition, 0, 0]}>
      {/* Cincin Halo Kaca di Lantai Podium */}
      <mesh position={[0, 0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.42, hovered ? 0.022 : 0.012, 14, 48]} />
        <meshPhysicalMaterial
          color={bar.palette.edgeColor}
          emissive={bar.palette.emissiveColor}
          emissiveIntensity={hovered ? 0.85 : 0.25}
          transparent
          opacity={hovered ? 0.95 : 0.45}
        />
      </mesh>

      <group
        ref={barGroupRef}
        position={[0, (instantGrowth ? bar.targetHeight : 0.06) / 2, 0]}
        scale={[1, instantGrowth ? bar.targetHeight : 0.06, 1]}
      >
        {/* Selubung Pilar Kaca Beveled */}
        <RoundedBox
          args={[0.68, 1, 0.68]}
          radius={0.08}
          smoothness={4}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
            if (typeof document !== 'undefined') {
              document.body.style.cursor = 'pointer';
            }
            onHoverChange(bar);
          }}
          onPointerOut={(e) => {
            e.stopPropagation();
            setHovered(false);
            if (typeof document !== 'undefined') {
              document.body.style.cursor = '';
            }
            onHoverChange(null);
          }}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(bar);
          }}
        >
          <meshPhysicalMaterial
            ref={materialRef}
            color={bar.palette.glassColor}
            emissive={bar.palette.emissiveColor}
            emissiveIntensity={0.14}
            roughness={0.07}
            metalness={0.06}
            clearcoat={1}
            clearcoatRoughness={0.05}
            iridescence={0.44}
            ior={1.48}
            transparent
            opacity={0.72}
          />
        </RoundedBox>

        {/* Inti Cahaya Internal di Dalam Pilar Kaca */}
        <mesh>
          <cylinderGeometry args={[0.14, 0.18, 0.9, 20]} />
          <meshPhysicalMaterial
            color={bar.palette.edgeColor}
            emissive={bar.palette.emissiveColor}
            emissiveIntensity={hovered ? 0.9 : 0.45}
            roughness={0.15}
            transparent
            opacity={0.62}
          />
        </mesh>
      </group>

      {/* Pill Glassmorphic Persentase di Puncak Balok */}
      <Html
        position={[0, bar.targetHeight + 0.25, 0]}
        center
        style={{ pointerEvents: 'none' }}
      >
        <span className="whitespace-nowrap rounded-full border border-white/25 bg-slate-950/65 px-2 py-0.5 font-mono text-[11px] font-bold text-white shadow-sm backdrop-blur-md tabular-nums">
          {compactLabel ? `${Math.round(bar.percent)}%` : formatPercent(bar.percent)}
        </span>
      </Html>

      {/* Label Kode Singkat Kelas di Depan Podium */}
      <Html
        position={[0, -0.15, 0.74]}
        center
        style={{ pointerEvents: 'none' }}
      >
        <span className="whitespace-nowrap text-[11px] font-semibold tracking-tight text-slate-200">
          {bar.short}
        </span>
      </Html>
    </group>
  );
}
