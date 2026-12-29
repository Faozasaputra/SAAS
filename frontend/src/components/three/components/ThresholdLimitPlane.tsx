import { useEffect, useMemo } from 'react';
import { DoubleSide, EdgesGeometry, PlaneGeometry } from 'three';
import { computeThresholdHeight3D } from '../utils/attendanceSceneMath';

export interface ThresholdLimitPlaneProps {
  threshold: number;
  width: number;
  depth?: number;
}

/**
 * Bidang horizontal penanda batas minimum kehadiran (mis. 75%) pada grafik balok 3D.
 */
export function ThresholdLimitPlane({
  threshold,
  width,
  depth = 1.72,
}: ThresholdLimitPlaneProps) {
  const yPos = computeThresholdHeight3D(threshold);

  const { planeGeometry, edgesGeometry } = useMemo(() => {
    const plane = new PlaneGeometry(width, depth);
    plane.rotateX(-Math.PI / 2);
    const edges = new EdgesGeometry(plane);
    return { planeGeometry: plane, edgesGeometry: edges };
  }, [width, depth]);

  useEffect(() => {
    return () => {
      planeGeometry.dispose();
      edgesGeometry.dispose();
    };
  }, [planeGeometry, edgesGeometry]);

  return (
    <group position={[0, yPos, 0]}>
      <mesh geometry={planeGeometry}>
        <meshBasicMaterial
          color="#e9b45a"
          transparent
          opacity={0.11}
          depthWrite={false}
          side={DoubleSide}
        />
      </mesh>
      <lineSegments geometry={edgesGeometry}>
        <lineBasicMaterial color="#fbbf24" />
      </lineSegments>
    </group>
  );
}
