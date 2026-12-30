import { Float, Sparkles } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { CampusParallaxBackdrop } from '../components/CampusParallaxBackdrop';
import { ThreeCanvasShell } from '../components/ThreeCanvasShell';
import { RestrainedOrbitControls } from '../controls/RestrainedOrbitControls';
import { StudioAcademicLights } from '../lights/StudioAcademicLights';
import {
  GraduationCap3D,
  OpenResearchBook3D,
  ResearchAtom3D,
} from '../models/AcademicResearchModels';

/**
 * Diorama 3D Pendidikan & Riset Akademik pada halaman Login:
 * - Buku Riset Terbuka (Open Hardcover Book) di dasar
 * - Model Atom Ilmu Pengetahuan (Bohr Scientific Research Atom) berotasi di pusat
 * - Topi Toga Wisuda (Graduation Mortarboard Cap) di puncak
 * Diposisikan pada zona kanan-bawah yang terbuka agar tidak bertabrakan dengan kartu judul
 * maupun terpotong di tepi layar.
 */
function ResponsiveAcademicDiorama({
  isDark,
  isPlaying,
}: {
  isDark: boolean;
  isPlaying: boolean;
}) {
  const viewport = useThree((s) => s.viewport);

  const minDim = Math.min(viewport.width, viewport.height);
  const dioramaScale = Math.min(Math.max(minDim * 0.165, 0.36), 0.54);
  const approxHalfW = 0.88 * dioramaScale;

  // Tempatkan diorama di sisi kanan-bawah panggung agar topi toga dan buku tampil utuh
  const maxSafeX = Math.max(0, viewport.width / 2 - approxHalfW - 0.24);
  const anchorX = Math.min(Math.max(viewport.width * 0.22, 0.28), maxSafeX);
  const anchorY = -Math.min(Math.max(viewport.height * 0.12, 0.16), 0.34);

  return (
    <>
      {/* Target selalu di [0, 0, 0] agar latar paralaks tetap simetris & penuh tepi-ke-tepi */}
      <RestrainedOrbitControls
        target={[0, 0, 0]}
        minAzimuthAngle={-0.32}
        maxAzimuthAngle={0.32}
        minPolarAngle={Math.PI * 0.38}
        maxPolarAngle={Math.PI * 0.54}
      />

      <Float
        speed={isPlaying ? 1.45 : 0}
        rotationIntensity={isPlaying ? 0.14 : 0}
        floatIntensity={isPlaying ? 0.22 : 0}
      >
        <group position={[anchorX, anchorY, 0.1]} scale={dioramaScale}>
          {/* Buku Riset Terbuka di Dasar */}
          <OpenResearchBook3D
            position={[0, -0.56, 0]}
            scale={0.94}
            coverColor={isDark ? '#0f5132' : '#14532d'}
            playing={isPlaying}
          />

          {/* Model Atom Ilmu Pengetahuan & Riset di Pusat */}
          <ResearchAtom3D
            position={[0, 0.22, 0.06]}
            scale={0.8}
            accentColor={isDark ? '#34d399' : '#10b981'}
            secondaryColor="#38bdf8"
            playing={isPlaying}
          />

          {/* Topi Toga Wisuda di Puncak */}
          <GraduationCap3D
            position={[0, 1.0, 0]}
            scale={0.54}
            playing={isPlaying}
          />
        </group>
      </Float>

      <Sparkles
        count={24}
        scale={[Math.max(viewport.width * 0.72, 2.8), Math.max(viewport.height * 0.65, 2.0), 2]}
        position={[anchorX * 0.5, anchorY * 0.5, 0.35]}
        size={2.4}
        speed={isPlaying ? 0.3 : 0}
        opacity={isDark ? 0.72 : 0.58}
        color={isDark ? '#a7f3d0' : '#fef3c7'}
      />
    </>
  );
}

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
      <ResponsiveAcademicDiorama isDark={isDark} isPlaying={isPlaying} />
    </ThreeCanvasShell>
  );
}
