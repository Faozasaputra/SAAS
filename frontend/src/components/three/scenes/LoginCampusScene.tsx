import { usePreferencesStore } from '@/stores/preferencesStore';
import { CampusParallaxBackdrop } from '../components/CampusParallaxBackdrop';
import {
  AmbientDustParticles,
  FloatingAcademicNodes,
} from '../components/FloatingAcademicNodes';
import { ThreeCanvasShell } from '../components/ThreeCanvasShell';
import { StudioAcademicLights } from '../lights/StudioAcademicLights';
import { SaasEmblemModel } from '../models/SaasEmblemModel';

/**
 * Pengalaman visual 3D pada halaman Login:
 * - Latar paralaks gedung kampus siang/malam berbasis depth-map shader
 * - Model 3D GLTF/GLB lambang berlapis akademik SAAS (/models/saas-emblem.glb)
 * - Simpul struktur akademik geometris & partikel debu cahaya ambien
 * - Otomatis nonaktif / kembali ke ilustrasi kampus 2D bila motion='nonaktif' atau tanpa WebGL.
 */
export default function LoginCampusScene() {
  const isDark = usePreferencesStore((s) => s.isDark);
  const motion = usePreferencesStore((s) => s.motion);

  if (motion === 'nonaktif') {
    return null;
  }

  const isPlaying = motion === 'aktif';

  return (
    <ThreeCanvasShell
      fallback={null}
      playing={isPlaying}
      camera={{ fov: 32, position: [0, 0, 5.2], near: 0.1, far: 50 }}
      className="pointer-events-auto h-full w-full"
    >
      <StudioAcademicLights preset={isDark ? 'campus-night' : 'campus-day'} />
      <CampusParallaxBackdrop isDark={isDark} playing={isPlaying} />
      <FloatingAcademicNodes isDark={isDark} playing={isPlaying} />
      <SaasEmblemModel position={[1.45, 0.65, 0.2]} scale={0.56} playing={isPlaying} />
      <AmbientDustParticles
        count={48}
        width={6.5}
        height={4.2}
        depth={2.8}
        yOffset={-2.1}
        color={isDark ? '#6ee7b7' : '#ecfdf5'}
        playing={isPlaying}
      />
    </ThreeCanvasShell>
  );
}
