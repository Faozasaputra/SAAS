import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';
import type { Group, Mesh } from 'three';
import type { SystemBeaconMetrics } from '../utils/attendanceSceneMath';

export interface SystemStatusBeacon3DProps {
  metrics: SystemBeaconMetrics;
  position: [number, number, number];
  playing: boolean;
  onHoverChange: (hovered: boolean) => void;
  onSelect: () => void;
}

/**
 * Suar 3D Pemantauan Sistem & Otomatisasi pada Dashboard Administrator.
 * Menampilkan status aktual heartbeat worker APScheduler serta satelit indikator
 * sesuai jumlah alert kritis/peringatan nyata dari GET /api/dashboard.
 */
export function SystemStatusBeacon3D({
  metrics,
  position,
  playing,
  onHoverChange,
  onSelect,
}: SystemStatusBeacon3DProps) {
  const ringRef = useRef<Group | null>(null);
  const coreRef = useRef<Mesh | null>(null);
  const [hovered, setHovered] = useState(false);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (ringRef.current && playing && metrics.workerOnline) {
      ringRef.current.rotation.y += delta * 0.9;
    }
    if (coreRef.current && playing) {
      const pulse = metrics.workerOnline ? 1 + Math.sin(t * 2.6) * 0.08 : 0.95;
      coreRef.current.scale.setScalar(hovered ? pulse * 1.15 : pulse);
    }
  });

  const satellites = Array.from({ length: metrics.orbitNodeCount }, (_, idx) => {
    const angle = (idx / Math.max(metrics.orbitNodeCount, 1)) * Math.PI * 2;
    return {
      key: idx,
      x: Math.cos(angle) * 0.44,
      z: Math.sin(angle) * 0.44,
      isCritical: idx < metrics.criticalAlerts,
    };
  });

  return (
    <group position={position}>
      {/* Tiang Penyangga Suar */}
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[0.04, 0.07, 0.7, 12]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.3} />
      </mesh>

      {/* Inti Kristal Status Worker */}
      <mesh
        ref={coreRef}
        position={[0, 0.95, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          if (typeof document !== 'undefined') {
            document.body.style.cursor = 'pointer';
          }
          onHoverChange(true);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
          if (typeof document !== 'undefined') {
            document.body.style.cursor = '';
          }
          onHoverChange(false);
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <octahedronGeometry args={[0.24, 0]} />
        <meshPhysicalMaterial
          color={metrics.beaconColor}
          emissive={metrics.beaconColor}
          emissiveIntensity={hovered ? 0.75 : 0.42}
          roughness={0.15}
          clearcoat={1}
        />
      </mesh>

      {/* Cincin Orbit & Satelit Alert Nyata */}
      <group ref={ringRef} position={[0, 0.95, 0]} rotation={[0.25, 0, 0.15]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.44, 0.015, 10, 36]} />
          <meshStandardMaterial
            color={metrics.beaconColor}
            emissive={metrics.beaconColor}
            emissiveIntensity={0.25}
            transparent
            opacity={metrics.workerOnline ? 0.85 : 0.4}
          />
        </mesh>

        {satellites.map((sat) => (
          <mesh key={sat.key} position={[sat.x, 0, sat.z]}>
            <sphereGeometry args={[0.055, 10, 10]} />
            <meshStandardMaterial
              color={sat.isCritical ? '#f87171' : '#fbbf24'}
              emissive={sat.isCritical ? '#ef4444' : '#f59e0b'}
              emissiveIntensity={0.6}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
