import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry, EdgesGeometry, Group, MeshPhysicalMaterial } from 'three';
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
 * Satu balok kaca clearcoat 3D untuk kehadiran satu kelas, tinggi proporsional 1:1
 * terhadap persentase kehadiran nyata dari backend Flask.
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
  const barGroupRef = useRef<Group | null>(null);
  const materialRef = useRef<MeshPhysicalMaterial | null>(null);
  const grownRef = useRef(instantGrowth ? 1 : 0);
  const [hovered, setHovered] = useState(false);

  const { boxGeometry, edgesGeometry } = useMemo(() => {
    const box = new BoxGeometry(0.72, 1, 0.72);
    box.translate(0, 0.5, 0);
    const edges = new EdgesGeometry(box);
    return { boxGeometry: box, edgesGeometry: edges };
  }, []);

  useEffect(() => {
    return () => {
      boxGeometry.dispose();
      edgesGeometry.dispose();
      if (typeof document !== 'undefined') {
        document.body.style.cursor = '';
      }
    };
  }, [boxGeometry, edgesGeometry]);

  useFrame((state, delta) => {
    const grp = barGroupRef.current;
    const mat = materialRef.current;
    if (!grp || !mat) return;

    const clampedDelta = Math.min(delta, 0.05);
    grownRef.current = instantGrowth
      ? 1
      : Math.min(1, grownRef.current + clampedDelta / 0.85);

    const share = Math.max(
      0,
      Math.min(1, grownRef.current * 1.5 - (index * 0.5) / Math.max(totalBars, 1)),
    );
    const easedHeight = bar.targetHeight * (1 - (1 - share) ** 3) || 0.001;
    grp.scale.y = easedHeight;

    mat.opacity = hovered ? 0.96 : 0.76;

    if (playing) {
      const clock = state.clock.elapsedTime;
      const wave = ((clock % 7) / 7) * (totalBars + 6) - 3 - index;
      mat.emissiveIntensity =
        (hovered ? 0.35 : 0) + 0.38 * Math.exp(-wave * wave * 0.6);
    } else {
      mat.emissiveIntensity = hovered ? 0.35 : 0;
    }
  });

  const compactLabel = totalBars >= 9;

  return (
    <group position={[bar.xPosition, 0, 0]}>
      <group ref={barGroupRef} scale={[1, instantGrowth ? bar.targetHeight : 0.001, 1]}>
        <mesh
          geometry={boxGeometry}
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
            emissiveIntensity={0}
            roughness={0.14}
            clearcoat={1}
            clearcoatRoughness={0.1}
            transparent
            opacity={0.76}
          />
        </mesh>

        <lineSegments geometry={edgesGeometry}>
          <lineBasicMaterial
            color={bar.palette.edgeColor}
            transparent
            opacity={hovered ? 1 : 0.58}
          />
        </lineSegments>
      </group>

      {/* Label Persentase di Puncak Balok */}
      <Html
        position={[0, bar.targetHeight + 0.22, 0]}
        center
        style={{ pointerEvents: 'none' }}
      >
        <span className="whitespace-nowrap rounded bg-slate-950/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-100 shadow-sm tabular-nums">
          {compactLabel
            ? `${Math.round(bar.percent)}%`
            : formatPercent(bar.percent)}
        </span>
      </Html>

      {/* Label Kode Singkat Kelas di Depan Podium */}
      <Html
        position={[0, -0.14, 0.72]}
        center
        style={{ pointerEvents: 'none' }}
      >
        <span className="whitespace-nowrap text-[10px] font-semibold tracking-tight text-slate-300">
          {bar.short}
        </span>
      </Html>
    </group>
  );
}
