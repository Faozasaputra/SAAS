import { BellRing, CheckCircle2, GraduationCap, Sparkles } from 'lucide-react';
import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { useWebGLSupport } from '@/components/three/hooks/useWebGLSupport';
import { usePreferencesStore } from '@/stores/preferencesStore';

const LazyLoginCampusScene = lazy(
  () => import('@/components/three/scenes/LoginCampusScene'),
);

export interface LoginVisualShowcaseProps {
  threeSlot?: ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: CheckCircle2,
    label: 'Presensi Harian',
    iconClass: 'text-emerald-300',
  },
  {
    icon: GraduationCap,
    label: 'Nilai & Tugas Terpadu',
    iconClass: 'text-sky-300',
  },
  {
    icon: BellRing,
    label: 'Peringatan Otomatis',
    iconClass: 'text-amber-300',
  },
] as const;

function useLargeShowcaseViewport(): boolean {
  const [isLarge, setIsLarge] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
    return window.matchMedia('(min-width: 768px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mql = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsLarge(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isLarge;
}

export function LoginVisualShowcase({ threeSlot }: LoginVisualShowcaseProps) {
  const isDark = usePreferencesStore((s) => s.isDark);
  const motion = usePreferencesStore((s) => s.motion);
  const webglSupported = useWebGLSupport();
  const isLargeViewport = useLargeShowcaseViewport();

  const isThreeActive =
    threeSlot !== undefined || (webglSupported && isLargeViewport && motion !== 'nonaktif');

  const resolvedThreeSlot =
    threeSlot !== undefined ? (
      threeSlot
    ) : webglSupported && isLargeViewport && motion !== 'nonaktif' ? (
      <Suspense fallback={null}>
        <LazyLoginCampusScene />
      </Suspense>
    ) : null;

  return (
    <section
      id="campus-showcase"
      data-depth="/images/campus-depth.webp"
      aria-label="Identitas visual Smart Academic Automation System"
      className="relative h-full min-h-[196px] w-full overflow-hidden bg-slate-950 select-none mobile-landscape:min-h-full lg:min-h-full"
    >
      <img
        src={isDark ? '/images/campus-night.webp' : '/images/campus-day.webp'}
        width={1440}
        height={1440}
        decoding="async"
        alt="Gedung universitas beratap joglo dengan pendopo, plaza, dan patung buku terbuka"
        className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500"
      />

      {resolvedThreeSlot && <div className="absolute inset-0 z-[1]">{resolvedThreeSlot}</div>}

      {/* Scrim penuh tepi-ke-tepi agar teks kontras tinggi tanpa garis potong */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-br from-slate-950/75 via-slate-950/20 to-slate-950/75"
      />

      {/* Menggunakan pointer-events-none agar diorama 3D akademik tetap interaktif */}
      <div className="pointer-events-none relative z-[3] flex h-full flex-col justify-end gap-4 p-5 text-white mobile-landscape:justify-between mobile-landscape:p-6 lg:justify-between lg:p-8 xl:p-10">
        <div className="max-w-[400px] rounded-2xl border border-white/15 bg-slate-950/55 p-4 shadow-float backdrop-blur-md sm:p-5 lg:max-w-[415px]">
          <span className="inline-flex items-center rounded-full border border-emerald-300/35 bg-emerald-400/15 px-3 py-1 text-[11px] font-semibold tracking-wide text-emerald-200">
            Smart Academic Automation System
          </span>
          <h1 className="mt-2.5 font-editorial text-xl font-semibold leading-snug tracking-[-0.015em] text-white sm:text-2xl mobile-landscape:text-xl lg:text-[1.85rem] xl:text-[2.05rem]">
            Nilai, presensi, dan peringatan akademik dalam satu tempat
          </h1>
          <p className="mt-2 hidden text-xs leading-relaxed text-slate-200/90 mobile-landscape:block lg:block lg:text-[13px]">
            Sistem memeriksa kehadiran serta progres penilaian setiap hari dan memberi tahu pihak
            terkait sebelum terlambat.
          </p>
        </div>

        <div className="hidden flex-wrap items-center justify-between gap-2 mobile-landscape:flex short-landscape:hidden lg:flex">
          <div className="flex flex-wrap gap-2">
            {HIGHLIGHTS.map(({ icon: Icon, label, iconClass }) => (
              <div
                key={label}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/60 px-3 py-1.5 text-xs font-medium text-slate-100 backdrop-blur-md"
              >
                <Icon className={`h-3.5 w-3.5 ${iconClass}`} aria-hidden="true" />
                <span>{label}</span>
              </div>
            ))}
          </div>

          {isThreeActive && (
            <span className="hidden items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/55 px-3 py-1.5 text-[11px] font-medium text-emerald-100 backdrop-blur-md xl:inline-flex">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              3D Akademik · Geser atau klik
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
