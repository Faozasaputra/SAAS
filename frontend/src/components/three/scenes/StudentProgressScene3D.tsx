import { Float, Html, Sparkles } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { ArrowUpRight, BarChart2, Cuboid, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Group } from 'three';
import { useAuth } from '@/hooks/useAuth';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { formatPercent } from '@/utils/format';
import { ThreeCanvasShell } from '../components/ThreeCanvasShell';
import { RestrainedOrbitControls } from '../controls/RestrainedOrbitControls';
import { useWebGLSupport } from '../hooks/useWebGLSupport';
import { StudioAcademicLights } from '../lights/StudioAcademicLights';
import {
  GraduationCap3D,
  OpenResearchBook3D,
  ResearchAtom3D,
} from '../models/AcademicResearchModels';

type StudentFocusKey = 'overview' | 'attendance' | 'assignments' | 'grades';
type StudentHoverKey = 'attendance' | 'assignments' | 'cap' | 'book' | 'atom' | null;

function StudentAcademicProgress3D({
  attendancePercent,
  threshold,
  submittedShare,
  lowAttendance,
  centerAttendanceLabel,
  centerTaskLabel,
  focusMode,
  playing,
  onHover,
  onNavigate,
}: {
  attendancePercent: number | null;
  threshold: number;
  submittedShare: number | null;
  lowAttendance: boolean;
  centerAttendanceLabel: string;
  centerTaskLabel: string;
  focusMode: StudentFocusKey;
  playing: boolean;
  onHover: (key: StudentHoverKey) => void;
  onNavigate: (path: string) => void;
}) {
  const groupRef = useRef<Group | null>(null);
  const [hovered, setHovered] = useState<StudentHoverKey>(null);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    };
  }, []);

  const attArc = Math.max(
    0.08,
    (Math.max(0, Math.min(100, attendancePercent ?? 0)) / 100) * Math.PI * 2,
  );
  const taskArc = Math.max(
    0.08,
    (Math.max(0, Math.min(100, submittedShare ?? 0)) / 100) * Math.PI * 2,
  );

  // Penanda batas kehadiran 3D di lingkaran luar (mulai dari puncak PI/2 searah berlawanan jarum jam)
  const thresholdAngle = Math.PI / 2 + (Math.max(0, Math.min(100, threshold)) / 100) * Math.PI * 2;
  const outerRadius = 1.32;
  const markerX = Math.cos(thresholdAngle) * outerRadius;
  const markerY = Math.sin(thresholdAngle) * outerRadius;

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (groupRef.current) {
      const focusBiasY =
        focusMode === 'attendance'
          ? -0.22
          : focusMode === 'assignments'
            ? 0.22
            : focusMode === 'grades'
              ? 0.08
              : 0;
      const focusBiasX = focusMode === 'grades' ? -0.22 : -0.14;
      const targetScale = focusMode === 'overview' ? 1 : 1.05;

      const tiltX = focusBiasX - state.pointer.y * 0.12;
      const tiltY = focusBiasY + state.pointer.x * 0.22;
      const ease = 1 - Math.exp(-dt * 7);

      groupRef.current.rotation.x += (tiltX - groupRef.current.rotation.x) * ease;
      groupRef.current.rotation.y += (tiltY - groupRef.current.rotation.y) * ease;
      groupRef.current.scale.setScalar(
        groupRef.current.scale.x + (targetScale - groupRef.current.scale.x) * ease,
      );
    }
  });

  const bindElement = (key: Exclude<StudentHoverKey, null>, path: string) => ({
    onPointerOver: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setHovered(key);
      onHover(key);
      if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
    },
    onPointerOut: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setHovered(null);
      onHover(null);
      if (typeof document !== 'undefined') document.body.style.cursor = '';
    },
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onNavigate(path);
    },
  });

  const attActive = hovered === 'attendance' || focusMode === 'attendance';
  const taskActive = hovered === 'assignments' || focusMode === 'assignments';
  const capActive = hovered === 'cap' || focusMode === 'grades';

  return (
    <group ref={groupRef}>
      {/* Podium Meja Studi Akademik Halus */}
      <group position={[0, -0.66, 0.04]}>
        <mesh>
          <cylinderGeometry args={[0.78, 0.86, 0.07, 48]} />
          <meshPhysicalMaterial
            color="#0f172a"
            roughness={0.35}
            metalness={0.35}
            clearcoat={0.6}
          />
        </mesh>
        <mesh position={[0, 0.038, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.78, 0.012, 16, 64]} />
          <meshStandardMaterial color="#d97706" roughness={0.25} metalness={0.82} />
        </mesh>
      </group>

      {/* Cincin Luar: Kehadiran + Pin Batas Emas 3D */}
      <group scale={attActive ? 1.05 : 1}>
        <mesh {...bindElement('attendance', '/presensi')}>
          <torusGeometry args={[outerRadius, 0.068, 22, 112]} />
          <meshPhysicalMaterial color="#1e293b" roughness={0.22} transparent opacity={0.45} />
        </mesh>
        {attendancePercent !== null && attendancePercent > 0 && (
          <mesh rotation={[0, 0, Math.PI / 2]} {...bindElement('attendance', '/presensi')}>
            <torusGeometry args={[outerRadius, 0.088, 22, 112, attArc]} />
            <meshPhysicalMaterial
              color={lowAttendance ? '#f87171' : '#34d399'}
              emissive={lowAttendance ? '#dc2626' : '#059669'}
              emissiveIntensity={attActive ? 0.72 : 0.36}
              roughness={0.08}
              clearcoat={1}
              transparent
              opacity={0.95}
            />
          </mesh>
        )}
        {/* Pin Emas Penanda Batas Kehadiran */}
        <mesh position={[markerX, markerY, 0.06]} {...bindElement('attendance', '/presensi')}>
          <sphereGeometry args={[0.068, 20, 20]} />
          <meshStandardMaterial
            color="#fbbf24"
            emissive="#d97706"
            emissiveIntensity={attActive ? 0.85 : 0.4}
            roughness={0.2}
            metalness={0.82}
          />
        </mesh>
      </group>

      {/* Cincin Dalam: Tugas Dikumpulkan */}
      <group scale={taskActive ? 1.06 : 1} position={[0, 0, 0.06]}>
        <mesh {...bindElement('assignments', '/tugas')}>
          <torusGeometry args={[1.01, 0.058, 20, 96]} />
          <meshPhysicalMaterial color="#1e293b" roughness={0.22} transparent opacity={0.45} />
        </mesh>
        {submittedShare !== null && submittedShare > 0 && (
          <mesh rotation={[0, 0, Math.PI / 2]} {...bindElement('assignments', '/tugas')}>
            <torusGeometry args={[1.01, 0.076, 20, 96, taskArc]} />
            <meshPhysicalMaterial
              color="#f59e0b"
              emissive="#b45309"
              emissiveIntensity={taskActive ? 0.72 : 0.32}
              roughness={0.08}
              clearcoat={1}
              transparent
              opacity={0.95}
            />
          </mesh>
        )}
      </group>

      {/* Atom Riset & Ilmu Pengetahuan Mengorbit di Samping */}
      <ResearchAtom3D
        position={[0.88, 0.56, -0.32]}
        scale={0.42}
        accentColor="#34d399"
        secondaryColor="#38bdf8"
        playing={playing}
        onHoverChange={(isOver) => {
          setHovered(isOver ? 'atom' : null);
          onHover(isOver ? 'atom' : null);
        }}
        onClick={() => onNavigate('/kelas')}
      />

      {/* Pusat: Buku Studi Terbuka + Topi Toga Wisuda */}
      <group position={[0, -0.05, 0.1]}>
        <OpenResearchBook3D
          position={[0, -0.36, 0]}
          scale={0.62}
          coverColor="#0f5132"
          playing={playing}
          onClick={() => onNavigate('/kelas')}
        />
        <group scale={capActive ? 1.1 : 1}>
          <GraduationCap3D
            position={[0, 0.3, 0]}
            scale={0.6}
            playing={playing}
            onClick={() => onNavigate('/nilai')}
          />
        </group>
      </group>

      <Html position={[-1.42, 0.96, 0.16]} center style={{ pointerEvents: 'none' }}>
        <span className="whitespace-nowrap rounded-full border border-emerald-300/40 bg-slate-950/80 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-100 tabular-nums shadow-xs">
          Hadir {centerAttendanceLabel}
        </span>
      </Html>
      <Html position={[1.38, -0.92, 0.16]} center style={{ pointerEvents: 'none' }}>
        <span className="whitespace-nowrap rounded-full border border-amber-300/40 bg-slate-950/80 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-100 tabular-nums shadow-xs">
          Tugas {centerTaskLabel}
        </span>
      </Html>
    </group>
  );
}

const FOCUS_OPTIONS: ReadonlyArray<{
  key: StudentFocusKey;
  label: string;
  href?: string;
  cta?: string;
}> = [
  { key: 'overview', label: 'Ikhtisar' },
  { key: 'attendance', label: 'Kehadiran', href: '/presensi', cta: 'Presensi' },
  { key: 'assignments', label: 'Tugas', href: '/tugas', cta: 'Tugas' },
  { key: 'grades', label: 'Toga & Nilai', href: '/nilai', cta: 'Nilai' },
];

export interface StudentProgressScene3DProps {
  attendanceAverage: number | null;
  threshold: number;
  lowAttendance: boolean;
  submittedShare: number | null;
  submittedLabel: string;
  openAssignments: number;
  fallback2D: ReactNode;
}

export default function StudentProgressScene3D({
  attendanceAverage,
  threshold,
  lowAttendance,
  submittedShare,
  submittedLabel,
  openAssignments,
  fallback2D,
}: StudentProgressScene3DProps) {
  const navigate = useNavigate();
  const { persistPreferences } = useAuth();
  const webglSupported = useWebGLSupport();
  const motion = usePreferencesStore((s) => s.motion);

  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(max-width: 639px)').matches ? '2d' : '3d';
    }
    return '3d';
  });
  const [hovered, setHovered] = useState<StudentHoverKey>(null);
  const [focusMode, setFocusMode] = useState<StudentFocusKey>('overview');

  const playing = motion === 'aktif';
  const activeFocusMeta = FOCUS_OPTIONS.find((item) => item.key === focusMode);

  if (!webglSupported || viewMode === '2d') {
    return (
      <div className="space-y-2.5">
        {fallback2D}
        {webglSupported && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand-ink transition hover:bg-brand hover:text-brand-on"
            >
              <Cuboid className="h-3.5 w-3.5" aria-hidden="true" />
              Visual 3D Studi
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex min-h-[282px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/95 text-slate-100 shadow-card">
      {/* Header Kontrol 3D */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-3.5 pt-3 text-xs">
        <span className="font-semibold text-emerald-100">Studio Studi 3D</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              void persistPreferences({
                motion: motion === 'aktif' ? 'minimal' : 'aktif',
              }).catch(() => {})
            }
            className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-white/15 bg-slate-900/80 px-2 py-1 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
          >
            {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            {playing ? 'Jeda' : 'Putar'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-white/15 bg-slate-900/80 px-2 py-1 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
          >
            <BarChart2 className="h-3 w-3" />
            2D
          </button>
        </div>
      </div>

      {/* Kanvas 3D Interaktif */}
      <div className="h-[196px] w-full touch-pan-y">
        <ThreeCanvasShell
          ariaLabel={`Visualisasi 3D studi mahasiswa: rata-rata kehadiran ${formatPercent(attendanceAverage)}, tugas dikumpulkan ${submittedLabel}`}
          playing={playing}
          camera={{ fov: 32, position: [0, 0.05, 5.55], near: 0.1, far: 50 }}
          onContextLostFallback={() => setViewMode('2d')}
          fallback={fallback2D}
        >
          <StudioAcademicLights preset="dashboard" />
          <RestrainedOrbitControls
            target={[0, -0.04, 0]}
            minAzimuthAngle={-0.55}
            maxAzimuthAngle={0.55}
            minPolarAngle={Math.PI * 0.32}
            maxPolarAngle={Math.PI * 0.64}
          />
          <Float
            speed={playing ? 1.5 : 0}
            rotationIntensity={playing ? 0.15 : 0}
            floatIntensity={playing ? 0.22 : 0}
          >
            <StudentAcademicProgress3D
              attendancePercent={attendanceAverage}
              threshold={threshold}
              submittedShare={submittedShare}
              lowAttendance={lowAttendance}
              centerAttendanceLabel={formatPercent(attendanceAverage)}
              centerTaskLabel={submittedLabel}
              focusMode={focusMode}
              playing={playing}
              onHover={setHovered}
              onNavigate={(path) => navigate(path)}
            />
          </Float>
          <Sparkles
            count={24}
            scale={[4.4, 2.9, 2.2]}
            size={2.3}
            speed={playing ? 0.3 : 0}
            opacity={0.7}
            color="#a7f3d0"
          />
        </ThreeCanvasShell>
      </div>

      {/* Kontrol Fokus Interaktif + Keterangan Kontekstual */}
      <div className="relative z-10 space-y-2 border-t border-white/10 bg-slate-950/90 px-3.5 py-2.5 text-xs text-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {FOCUS_OPTIONS.map((opt) => {
              const selected = focusMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFocusMode(opt.key)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                    selected
                      ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40'
                      : 'bg-slate-900/80 text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {activeFocusMeta?.href && (
            <button
              type="button"
              onClick={() => navigate(activeFocusMeta.href!)}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-300 hover:text-emerald-200"
            >
              Buka {activeFocusMeta.cta}
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>

        <p className="truncate text-[11px] text-slate-300">
          {hovered === 'attendance' || focusMode === 'attendance' ? (
            <>
              Cincin luar: Kehadiran <strong>{formatPercent(attendanceAverage)}</strong> (pin emas =
              batas {formatPercent(threshold)})
            </>
          ) : hovered === 'assignments' || focusMode === 'assignments' ? (
            <>
              Cincin dalam: <strong>{submittedLabel}</strong> tugas terkumpul ({openAssignments}{' '}
              belum dikerjakan)
            </>
          ) : hovered === 'atom' ? (
            <>Atom Riset: Klik untuk membuka daftar mata kuliah &amp; kelas Anda</>
          ) : hovered === 'cap' || focusMode === 'grades' ? (
            <>Topi Toga &amp; Buku: Klik toga untuk memutar &amp; meninjau transkrip nilai</>
          ) : (
            <>Putar 3D atau pilih fokus di atas untuk meninjau presensi, tugas, dan nilai</>
          )}
        </p>
      </div>
    </div>
  );
}
