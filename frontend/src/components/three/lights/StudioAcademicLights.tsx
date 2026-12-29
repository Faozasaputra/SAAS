import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { isSoftwareWebGLRenderer } from '../hooks/useWebGLSupport';

export type LightingPreset = 'campus-day' | 'campus-night' | 'dashboard';

/**
 * Pencahayaan studio & refleksi lingkungan lokal berbasis RoomEnvironment (offline-ready,
 * tanpa unduhan HDR eksternal) dengan pembersihan tekstur PMREM otomatis saat unmount.
 * Melewati konvolusi cubemap PMREM pada software rasterizer (SwiftShader/VM) agar hemat CPU.
 */
export function StudioAcademicLights({ preset = 'dashboard' }: { preset?: LightingPreset }) {
  const { gl, scene } = useThree();

  useEffect(() => {
    if (isSoftwareWebGLRenderer()) {
      return undefined;
    }
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const envRT = generator.fromScene(room, 0.04);
    const previousEnv = scene.environment;

    scene.environment = envRT.texture;
    if ('environmentIntensity' in scene) {
      (scene as typeof scene & { environmentIntensity: number }).environmentIntensity =
        preset === 'campus-night' ? 0.38 : 0.55;
    }

    room.dispose();
    generator.dispose();

    return () => {
      if (scene.environment === envRT.texture) {
        scene.environment = previousEnv;
      }
      envRT.dispose();
    };
  }, [gl, scene, preset]);

  if (preset === 'campus-night') {
    return (
      <>
        <ambientLight intensity={0.45} color="#94a3b8" />
        <hemisphereLight args={['#38bdf8', '#0f172a', 0.55]} />
        <directionalLight position={[4, 6, 5]} intensity={1.7} color="#a7f3d0" />
        <directionalLight position={[-5, 3, -3]} intensity={1.2} color="#fbbf24" />
      </>
    );
  }

  if (preset === 'campus-day') {
    return (
      <>
        <ambientLight intensity={0.7} color="#f8fafc" />
        <hemisphereLight args={['#ecfdf5', '#1e293b', 0.65]} />
        <directionalLight position={[5, 8, 6]} intensity={2.2} color="#fff7ed" />
        <directionalLight position={[-5, 4, -4]} intensity={1.1} color="#6ee7b7" />
      </>
    );
  }

  return (
    <>
      <ambientLight intensity={0.5} color="#e2e8f0" />
      <hemisphereLight args={['#d1fae5', '#0f172a', 0.5]} />
      <directionalLight position={[4, 8, 6]} intensity={2.5} color="#fff4e0" />
      <directionalLight position={[-6, 4, -4]} intensity={1.45} color="#8fc7e0" />
    </>
  );
}
