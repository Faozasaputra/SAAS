import { OrbitControls } from '@react-three/drei';

export interface RestrainedOrbitControlsProps {
  target?: [number, number, number];
  minAzimuthAngle?: number;
  maxAzimuthAngle?: number;
  minPolarAngle?: number;
  maxPolarAngle?: number;
  enabled?: boolean;
}

/**
 * Kontrol orbit kamera yang dibatasi secara ergonomis (tanpa membajak scroll halaman)
 * sehingga pengguna dapat memutar sudut pandang balok kehadiran 3D dengan nyaman.
 */
export function RestrainedOrbitControls({
  target = [0, 1.15, 0],
  minAzimuthAngle = -0.52,
  maxAzimuthAngle = 0.52,
  minPolarAngle = Math.PI * 0.25,
  maxPolarAngle = Math.PI * 0.47,
  enabled = true,
}: RestrainedOrbitControlsProps) {
  return (
    <OrbitControls
      makeDefault
      enabled={enabled}
      target={target}
      enableZoom={false}
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.55}
      minAzimuthAngle={minAzimuthAngle}
      maxAzimuthAngle={maxAzimuthAngle}
      minPolarAngle={minPolarAngle}
      maxPolarAngle={maxPolarAngle}
    />
  );
}
