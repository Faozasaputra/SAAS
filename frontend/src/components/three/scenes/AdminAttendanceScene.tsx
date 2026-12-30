import { Sparkles } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { BarChart2, ChevronLeft, ChevronRight, Cuboid, Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Group, PerspectiveCamera } from 'three';
import { FlatAttendanceBars2D } from '@/features/dashboard/FlatAttendanceBars2D';
import { useAuth } from '@/hooks/useAuth';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { AdminDashboardData } from '@/types/domain';
import { formatPercent } from '@/utils/format';
import { AttendanceGlassBar } from '../components/AttendanceGlassBar';
import { AmbientDustParticles } from '../components/FloatingAcademicNodes';
import { SystemStatusBeacon3D } from '../components/SystemStatusBeacon3D';
import { ThreeCanvasShell } from '../components/ThreeCanvasShell';
import { ThresholdLimitPlane } from '../components/ThresholdLimitPlane';
import { RestrainedOrbitControls } from '../controls/RestrainedOrbitControls';
import { useWebGLSupport } from '../hooks/useWebGLSupport';
import { StudioAcademicLights } from '../lights/StudioAcademicLights';
import { GraduationCap3D, StackedTextbooks3D } from '../models/AcademicResearchModels';
import {
  computeAttendanceBars3D,
  computeSystemBeaconMetrics,
  type ComputedAttendanceBar3D,
  type SystemBeaconMetrics,
} from '../utils/attendanceSceneMath';

function ResponsiveDashboardCamera({ sceneSpanWidth }: { sceneSpanWidth: number }) {
  const { camera, size } = useThree();

  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera) || !size.width || !size.height) return;
    const aspect = size.width / size.height;
    const halfFovTangent = Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max(
      (sceneSpanWidth / 2 + 1.05) / (halfFovTangent * aspect),
      2.85 / halfFovTangent,
    );
    camera.position.set(0, 1.6 + distance * 0.23, distance);
    camera.lookAt(0, 1.2, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height, sceneSpanWidth]);

  return null;
}

function DashboardPodiumAssembly({
  bars,
  podiumWidth,
  threshold,
  beaconMetrics,
  playing,
  instantGrowth,
  onHoverBar,
  onSelectBar,
  onHoverBeacon,
  onSelectBeacon,
}: {
  bars: readonly ComputedAttendanceBar3D[];
  podiumWidth: number;
  threshold: number;
  beaconMetrics: SystemBeaconMetrics;
  playing: boolean;
  instantGrowth: boolean;
  onHoverBar: (bar: ComputedAttendanceBar3D | null) => void;
  onSelectBar: (bar: ComputedAttendanceBar3D) => void;
  onHoverBeacon: (hovered: boolean) => void;
  onSelectBeacon: () => void;
}) {
  const assemblyRef = useRef<Group | null>(null);
  const fullFloorWidth = podiumWidth + 1.9;

  useFrame((state) => {
    if (!assemblyRef.current) return;
    if (playing) {
      const t = state.clock.elapsedTime;
      assemblyRef.current.position.y = Math.sin(t * 0.85) * 0.045;
    } else {
      assemblyRef.current.position.y = 0;
    }
  });

  const beaconX = podiumWidth / 2 + 0.65;
  const emblemX = -(podiumWidth / 2 + 0.65);

  return (
    <group ref={assemblyRef} rotation={[0, -0.14, 0]}>
      {/* Lantai Podium Kaca Frosted Reflektif */}
      <mesh position={[0, -0.045, 0]}>
        <boxGeometry args={[fullFloorWidth, 0.08, 1.88]} />
        <meshPhysicalMaterial
          color="#12352d"
          emissive="#064e3b"
          emissiveIntensity={0.18}
          roughness={0.14}
          metalness={0.22}
          clearcoat={1}
          clearcoatRoughness={0.08}
          transparent
          opacity={0.86}
        />
      </mesh>

      {/* Tumpukan Buku Akademik & Topi Toga Wisuda di Sisi Kiri Podium */}
      <group position={[emblemX, 0, 0]}>
        <StackedTextbooks3D position={[0, 0, 0]} scale={0.68} />
        <GraduationCap3D position={[0, 0.66, 0]} scale={0.44} playing={playing} />
      </group>

      {bars.map((bar, idx) => (
        <AttendanceGlassBar
          key={bar.id}
          bar={bar}
          index={idx}
          totalBars={bars.length}
          playing={playing}
          instantGrowth={instantGrowth}
          onHoverChange={onHoverBar}
          onSelect={onSelectBar}
        />
      ))}

      <ThresholdLimitPlane threshold={threshold} width={podiumWidth} />

      <SystemStatusBeacon3D
        metrics={beaconMetrics}
        position={[beaconX, 0, 0]}
        playing={playing}
        onHoverChange={onHoverBeacon}
        onSelect={onSelectBeacon}
      />
    </group>
  );
}

export interface AdminAttendanceSceneProps {
  classes: AdminDashboardData['attendance']['classes'];
  threshold: number;
  automation: AdminDashboardData['automation'];
  alerts: AdminDashboardData['alerts'];
}

export default function AdminAttendanceScene({
  classes,
  threshold,
  automation,
  alerts,
}: AdminAttendanceSceneProps) {
  const navigate = useNavigate();
  const { persistPreferences } = useAuth();
  const webglSupported = useWebGLSupport();
  const motion = usePreferencesStore((s) => s.motion);

  // Pada layar portrait ponsel sempit (< 640px), mulai dari 2D supaya scroll satu tangan mulus
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(max-width: 639px)').matches ? '2d' : '3d';
    }
    return '3d';
  });
  const [pageIndex, setPageIndex] = useState(0);
  const [hoveredBar, setHoveredBar] = useState<ComputedAttendanceBar3D | null>(null);
  const [beaconHovered, setBeaconHovered] = useState(false);

  const computed = useMemo(
    () => computeAttendanceBars3D(classes, pageIndex),
    [classes, pageIndex],
  );
  const beaconMetrics = useMemo(
    () => computeSystemBeaconMetrics(automation, alerts),
    [automation, alerts],
  );

  const playing = motion === 'aktif';
  const instantGrowth = motion === 'nonaktif';

  const handleToggleMotion = () => {
    const nextMotion = motion === 'aktif' ? 'minimal' : 'aktif';
    void persistPreferences({ motion: nextMotion }).catch(() => {});
  };

  if (!webglSupported || computed.measuredCount === 0 || viewMode === '2d') {
    return (
      <div className="relative flex h-full flex-col">
        <FlatAttendanceBars2D classes={classes} threshold={threshold} />
        {webglSupported && computed.measuredCount > 0 && (
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-brand/30 bg-brand-soft px-3 py-1.5 text-xs font-semibold text-brand-ink transition hover:bg-brand hover:text-brand-on"
            >
              <Cuboid className="h-3.5 w-3.5" aria-hidden="true" />
              Tampilan 3D
            </button>
          </div>
        )}
      </div>
    );
  }

  const ariaSummary = `Visualisasi 3D kehadiran per kelas. Batas ${formatPercent(threshold)}. ${computed.bars
    .map((b) => `${b.label} ${formatPercent(b.percent)}`)
    .join(', ')}`;

  const fullSceneWidth = computed.podiumWidth + 2.2;

  return (
    <div className="relative flex h-full min-h-[268px] flex-col justify-between overflow-hidden rounded-xl border border-slate-800 bg-slate-950/90 text-slate-100 shadow-card">
      {/* Header Kontrol & Info Batas Kehadiran */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 pt-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-white">Kehadiran &amp; riset akademik 3D</span>
          <span className="rounded-full border border-amber-400/35 bg-amber-400/15 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
            Batas {formatPercent(threshold)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {computed.totalPages > 1 && (
            <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-900/80 px-1 py-0.5 text-xs text-slate-200">
              <button
                type="button"
                aria-label="Kelompok kelas sebelumnya"
                disabled={computed.safePage <= 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-white/10 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-1 font-mono tabular-nums">
                {computed.safePage + 1}/{computed.totalPages}
              </span>
              <button
                type="button"
                aria-label="Kelompok kelas berikutnya"
                disabled={computed.safePage >= computed.totalPages - 1}
                onClick={() =>
                  setPageIndex((p) => Math.min(computed.totalPages - 1, p + 1))
                }
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg transition hover:bg-white/10 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleToggleMotion}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
          >
            {playing ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Jeda
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Putar
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900/80 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
          >
            <BarChart2 className="h-3.5 w-3.5" aria-hidden="true" />
            2D
          </button>
        </div>
      </div>

      {/* Kanvas 3D R3F */}
      <div className="h-[215px] w-full touch-pan-y sm:h-[230px]">
        <ThreeCanvasShell
          ariaLabel={ariaSummary}
          playing={playing}
          camera={{ fov: 28, position: [0, 2.8, 7.6], near: 0.1, far: 100 }}
          onContextLostFallback={() => setViewMode('2d')}
          fallback={<FlatAttendanceBars2D classes={classes} threshold={threshold} />}
        >
          <ResponsiveDashboardCamera sceneSpanWidth={fullSceneWidth} />
          <StudioAcademicLights preset="dashboard" />
          <RestrainedOrbitControls target={[0, 1.15, 0]} />

          <DashboardPodiumAssembly
            bars={computed.bars}
            podiumWidth={computed.podiumWidth}
            threshold={threshold}
            beaconMetrics={beaconMetrics}
            playing={playing}
            instantGrowth={instantGrowth}
            onHoverBar={setHoveredBar}
            onSelectBar={(bar) => navigate(`/kelas/${bar.id}#kehadiran`)}
            onHoverBeacon={setBeaconHovered}
            onSelectBeacon={() =>
              navigate(beaconMetrics.criticalAlerts > 0 ? '/alert' : '/otomatisasi')
            }
          />

          <Sparkles
            count={28}
            scale={[fullSceneWidth + 1.6, 3.6, 2.8]}
            position={[0, 1.5, 0]}
            size={2.8}
            speed={playing ? 0.35 : 0}
            opacity={0.75}
            color="#a7f3d0"
          />

          <AmbientDustParticles
            count={16}
            width={fullSceneWidth + 2}
            height={4.2}
            depth={3.6}
            color="#bfeeda"
            playing={playing}
          />
        </ThreeCanvasShell>
      </div>

      {/* Panel Akses Keyboard & Ringkasan Interaktif */}
      <div className="relative z-10 space-y-1.5 border-t border-white/10 bg-slate-950/75 px-4 py-2 text-xs text-slate-200">
        {hoveredBar ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="font-semibold text-white">{hoveredBar.label}</strong>
            <span>
              Kehadiran <strong>{formatPercent(hoveredBar.percent)}</strong> ·{' '}
              {hoveredBar.risk} peserta di bawah batas
            </span>
          </div>
        ) : beaconHovered ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="font-semibold text-white">
              {beaconMetrics.workerOnline
                ? `Worker aktif (${beaconMetrics.workerHost ?? 'server'})`
                : 'Worker otomatisasi mati'}
            </strong>
            <span>
              Hari ini {beaconMetrics.todaySuccessRuns} berhasil,{' '}
              {beaconMetrics.todayFailedRuns} gagal · {beaconMetrics.totalOpenAlerts} alert terbuka
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {computed.bars.map((bar) => (
              <button
                key={bar.id}
                type="button"
                onFocus={() => setHoveredBar(bar)}
                onBlur={() => setHoveredBar(null)}
                onMouseEnter={() => setHoveredBar(bar)}
                onMouseLeave={() => setHoveredBar(null)}
                onClick={() => navigate(`/kelas/${bar.id}#kehadiran`)}
                className="rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-xs font-medium text-slate-200 transition hover:border-emerald-400/50 hover:bg-emerald-500/15 hover:text-white"
              >
                {bar.short} · {formatPercent(bar.percent)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
