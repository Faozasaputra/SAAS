import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { isSoftwareWebGLRenderer } from '../hooks/useWebGLSupport';

export type LightingPreset = 'campus-day' | 'campus-night' | 'dashboard';

/**
 * Pencahayaan studio kaca kristal & refleksi lingkungan lokal berbasis RoomEnvironment
 * dengan key-light specular, rim-light zamrud/safir, serta fill-light emas hangat.
 */
export function StudioAcademicLights({ preset = 'dashboard' }: { preset?: LightingPreset }) {
  const { gl, scene } = useThree();

  useEffect(() => {
    if (isSoftwareWebGLRenderer()) {
      return undefined;
    }
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const envRT = generator.fromScene(room, 0.03);
    const previousEnv = scene.environment;

    scene.environment = envRT.texture;
    if ('environmentIntensity' in scene) {
      (scene as typeof scene & { environmentIntensity: number }).environmentIntensity =
        preset === 'campus-night' ? 0.85 : 1.08;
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
        <ambientLight intensity={0.55} color="#cbd5e1" />
        <hemisphereLight args={['#7dd3fc', '#0f172a', 0.7]} />
        <directionalLight position={[4.5, 6.5, 5.5]} intensity={2.3} color="#d1fae5" />
        <directionalLight position={[-5, 3.5, -3]} intensity={1.45} color="#fcd34d" />
        <pointLight position={[2.2, 1.8, 2.6]} intensity={2.4} distance={9} color="#34d399" />
        <pointLight position={[-2.4, -1.2, 2.2]} intensity={1.6} distance={8} color="#38bdf8" />
      </>
    );
  }

  if (preset === 'campus-day') {
    return (
      <>
        <ambientLight intensity={0.78} color="#f8fafc" />
        <hemisphereLight args={['#ecfdf5', '#1e293b', 0.8]} />
        <directionalLight position={[5, 8, 6]} intensity={2.6} color="#fffbeb" />
        <directionalLight position={[-5, 4, -4]} intensity={1.4} color="#6ee7b7" />
        <pointLight position={[2.4, 2, 2.8]} intensity={2.2} distance={9} color="#10b981" />
        <pointLight position={[-2, -1, 2.4]} intensity={1.5} distance={8} color="#fde68a" />
      </>
    );
  }

  return (
    <>
      <ambientLight intensity={0.62} color="#e2e8f0" />
      <hemisphereLight args={['#d1fae5', '#0f172a', 0.72]} />
      <directionalLight position={[4.5, 8.5, 6.5]} intensity={2.75} color="#fff7ed" />
      <directionalLight position={[-6, 4.5, -4]} intensity={1.65} color="#7dd3fc" />
      <pointLight position={[0, 3.2, 3.5]} intensity={2.1} distance={12} color="#6ee7b7" />
    </>
  );
}
