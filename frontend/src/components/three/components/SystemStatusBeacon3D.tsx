import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Group } from 'three';
import { ResearchAtom3D } from '../models/AcademicResearchModels';
import type { SystemBeaconMetrics } from '../utils/attendanceSceneMath';

export interface SystemStatusBeacon3DProps {
  metrics: SystemBeaconMetrics;
  position: [number, number, number];
  playing: boolean;
  onHoverChange: (hovered: boolean) => void;
  onSelect: () => void;
}

/**
 * Suar 3D Model Atom Riset Pemantauan Worker & Alert:
 * Lintasan elektron berputar aktif saat worker menyala, dilengkapi satelit alert nyata di orbit luar.
 */
export function SystemStatusBeacon3D({
  metrics,
  position,
  playing,
  onHoverChange,
  onSelect,
}: SystemStatusBeacon3DProps) {
  const alertRingRef = useRef<Group | null>(null);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (alertRingRef.current && playing && metrics.workerOnline) {
      alertRingRef.current.rotation.y += dt * 0.75;
    }
  });

  const satellites = Array.from({ length: metrics.orbitNodeCount }, (_, idx) => {
    const angle = (idx / Math.max(metrics.orbitNodeCount, 1)) * Math.PI * 2;
    return {
      key: idx,
      x: Math.cos(angle) * 0.52,
      z: Math.sin(angle) * 0.52,
      isCritical: idx < metrics.criticalAlerts,
    };
  });

  return (
    <group position={position}>
      {/* Pedestal Laboratorium / Akademik */}
      <mesh position={[0, 0.24, 0]}>
        <cylinderGeometry args={[0.06, 0.14, 0.48, 24]} />
        <meshStandardMaterial color="#1e293b" roughness={0.35} metalness={0.35} />
      </mesh>

      {/* Model Atom Riset sebagai Indikator Status Worker */}
      <ResearchAtom3D
        position={[0, 0.92, 0]}
        scale={0.62}
        accentColor={metrics.beaconColor}
        secondaryColor="#38bdf8"
        playing={playing && metrics.workerOnline}
        onHoverChange={onHoverChange}
        onClick={onSelect}
      />

      {/* Satelit Alert Nyata di Orbit Dasar */}
      <group ref={alertRingRef} position={[0, 0.92, 0]} rotation={[0.18, 0, 0.1]}>
        {satellites.map((sat) => (
          <mesh key={sat.key} position={[sat.x, 0, sat.z]}>
            <sphereGeometry args={[0.055, 16, 16]} />
            <meshPhysicalMaterial
              color={sat.isCritical ? '#fca5a5' : '#fde68a'}
              emissive={sat.isCritical ? '#ef4444' : '#f59e0b'}
              emissiveIntensity={0.75}
              roughness={0.1}
              clearcoat={1}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
