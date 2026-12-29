import { BellRing, CheckCircle2, GraduationCap } from 'lucide-react';
import { Suspense, lazy, type ReactNode } from 'react';
import { useWebGLSupport } from '@/components/three/hooks/useWebGLSupport';
import { usePreferencesStore } from '@/stores/preferencesStore';

const LazyLoginCampusScene = lazy(
  () => import('@/components/three/scenes/LoginCampusScene'),
);

export interface LoginVisualShowcaseProps {
  /**
   * Slot opsional untuk kanvas 3D React Three Fiber (dipasang pada Fase 8).
   * Bila belum dipasang atau WebGL tidak tersedia, ilustrasi kampus siang/malam tampil otomatis.
   */
  threeSlot?: ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: CheckCircle2,
    label: 'Pemantauan Kehadiran Harian',
  },
  {
    icon: GraduationCap,
    label: 'Komposisi Nilai & Tugas Terpadu',
  },
  {
    icon: BellRing,
    label: 'Peringatan Dini Otomatis',
  },
] as const;

export function LoginVisualShowcase({ threeSlot }: LoginVisualShowcaseProps) {
  const isDark = usePreferencesStore((s) => s.isDark);
  const motion = usePreferencesStore((s) => s.motion);
  const webglSupported = useWebGLSupport();

  const resolvedThreeSlot =
    threeSlot !== undefined ? (
      threeSlot
    ) : webglSupported && motion !== 'nonaktif' ? (
      <Suspense fallback={null}>
        <LazyLoginCampusScene />
      </Suspense>
    ) : null;

  return (
    <section
      id="campus-showcase"
      data-depth="/images/campus-depth.webp"
      aria-label="Identitas visual Smart Academic Automation System"
      className="relative min-h-[230px] overflow-hidden bg-slate-800 select-none"
    >
      <img
        src={isDark ? '/images/campus-night.webp' : '/images/campus-day.webp'}
        width={1440}
        height={1440}
        alt="Gedung universitas beratap joglo dengan pendopo, plaza, dan patung buku terbuka"
        className="absolute inset-0 h-full w-full object-cover object-[48%_60%] transition-opacity duration-500"
      />

      {resolvedThreeSlot && <div className="absolute inset-0 z-[1]">{resolvedThreeSlot}</div>}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-b from-slate-950/65 via-slate-950/20 to-slate-950/75"
      />

      <div className="relative z-[3] hidden h-full flex-col justify-between p-8 text-white lg:flex xl:p-12">
        <div className="max-w-lg space-y-3">
          <span className="inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-200 backdrop-blur-md">
            Smart Academic Automation System
          </span>
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
            Nilai, presensi, dan peringatan akademik dalam satu tempat
          </h1>
          <p className="text-sm leading-relaxed text-slate-200/95 xl:text-base">
            Sistem memeriksa kehadiran serta progres penilaian setiap hari dan memberi tahu pihak terkait sebelum
            terlambat.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {HIGHLIGHTS.map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/45 px-3.5 py-2 text-xs font-medium text-slate-100 backdrop-blur-md"
            >
              <Icon className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
