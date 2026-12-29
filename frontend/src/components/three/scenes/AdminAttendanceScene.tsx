import { useFrame, useThree } from '@react-three/fiber';
import { ChevronLeft, ChevronRight, Cuboid, BarChart2, Pause, Play } from 'lucide-react';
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
import { SaasEmblemModel } from '../models/SaasEmblemModel';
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
      {/* Lantai Podium Utama */}
      <mesh position={[0, -0.045, 0]}>
        <boxGeometry args={[fullFloorWidth, 0.08, 1.82]} />
        <meshStandardMaterial color="#1f3f36" roughness={0.48} metalness={0.12} />
      </mesh>

      {/* Model 3D GLB Lambang Akademik SAAS di Sisi Kiri Podium */}
      <SaasEmblemModel
        position={[emblemX, 0.52, 0]}
        scale={0.34}
        playing={playing}
      />

      {/* Balok Kaca Kehadiran per Kelas */}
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

      {/* Bidang Ambang Batas Minimum Kehadiran */}
      <ThresholdLimitPlane threshold={threshold} width={podiumWidth} />

      {/* Suar Pemantauan Worker & Alert Sistem di Sisi Kanan Podium */}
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

  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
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
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/45 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition hover:bg-white/10"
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
    <div className="relative flex h-full min-h-[265px] flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-slate-950/40 backdrop-blur-sm">
      {/* Header Kontrol & Info Batas Kehadiran */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 pt-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-white">Kehadiran & status sistem 3D</span>
          <span className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-200">
            Batas {formatPercent(threshold)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {computed.totalPages > 1 && (
            <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950/50 px-1.5 py-0.5 text-[11px] text-slate-200">
              <button
                type="button"
                aria-label="Kelompok kelas sebelumnya"
                disabled={computed.safePage <= 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                className="p-0.5 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="tabular-nums">
                {computed.safePage + 1}/{computed.totalPages}
              </span>
              <button
                type="button"
                aria-label="Kelompok kelas berikutnya"
                disabled={computed.safePage >= computed.totalPages - 1}
                onClick={() =>
                  setPageIndex((p) => Math.min(computed.totalPages - 1, p + 1))
                }
                className="p-0.5 disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleToggleMotion}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950/50 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/10"
          >
            {playing ? (
              <>
                <Pause className="h-3 w-3" aria-hidden="true" />
                Jeda animasi
              </>
            ) : (
              <>
                <Play className="h-3 w-3" aria-hidden="true" />
                Putar animasi
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setViewMode('2d')}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-950/50 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/10"
          >
            <BarChart2 className="h-3 w-3" aria-hidden="true" />
            2D
          </button>
        </div>
      </div>

      {/* Kanvas 3D R3F */}
      <div className="h-[220px] w-full sm:h-[235px]">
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

          <AmbientDustParticles
            count={68}
            width={fullSceneWidth + 2}
            height={4.2}
            depth={3.6}
            color="#bfeeda"
            playing={playing}
          />
        </ThreeCanvasShell>
      </div>

      {/* Tooltip Interaktif (Balok Kelas atau Suar Pemantauan Sistem) */}
      <div className="relative z-10 min-h-[34px] border-t border-white/10 bg-slate-950/55 px-4 py-1.5 text-xs text-slate-200">
        {hoveredBar ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="font-semibold text-white">{hoveredBar.label}</strong>
            <span>
              Kehadiran <strong>{formatPercent(hoveredBar.percent)}</strong> ·{' '}
              {hoveredBar.risk} peserta di bawah batas (klik untuk rincian)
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
              {beaconMetrics.todayFailedRuns} gagal · {beaconMetrics.totalOpenAlerts}{' '}
              alert terbuka
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">
            Geser untuk memutar sudut kamera · Arahkan kursor ke balok kelas atau suar kanan
            untuk detail
          </span>
        )}
      </div>
    </div>
  );
}
