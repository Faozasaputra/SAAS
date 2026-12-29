import type {
  AdminDashboardData,
  AttendanceZone,
  DashboardClassAttendance,
} from '@/types/domain';

/** Tinggi maksimum balok 3D pada kehadiran 100% (selaras dengan SCALE = 3.1 di scenes/bars.js). */
export const BAR_MAX_HEIGHT = 3.1;
export const BAR_STEP_X = 1.18;
export const MAX_BARS_PER_VIEW = 12;

export interface BarZonePalette {
  glassColor: string;
  edgeColor: string;
  emissiveColor: string;
}

export const ZONE_3D_PALETTES: Record<Exclude<AttendanceZone, null>, BarZonePalette> = {
  aman: {
    glassColor: '#3fae86',
    edgeColor: '#c9f2df',
    emissiveColor: '#5fe0b0',
  },
  mendekati: {
    glassColor: '#e0a03a',
    edgeColor: '#ffe2ad',
    emissiveColor: '#e0a03a',
  },
  kurang: {
    glassColor: '#e06a5c',
    edgeColor: '#ffd0c8',
    emissiveColor: '#f08a7d',
  },
};

export interface ComputedAttendanceBar3D {
  id: number;
  label: string;
  short: string;
  percent: number;
  risk: number;
  held: number;
  present: number;
  zone: Exclude<AttendanceZone, null>;
  targetHeight: number;
  xPosition: number;
  palette: BarZonePalette;
}

/**
 * Memetakan data aktual kehadiran per kelas dari GET /api/dashboard menjadi koordinat dan
 * tinggi balok 3D tanpa pernah mengarang angka fiktif. Kelas yang belum memiliki pertemuan
 * (percent === null) disaring keluar sama seperti perilaku sistem asli.
 */
export function computeAttendanceBars3D(
  classes: readonly DashboardClassAttendance[],
  pageIndex = 0,
  pageSize = MAX_BARS_PER_VIEW,
): {
  measuredCount: number;
  totalPages: number;
  safePage: number;
  podiumWidth: number;
  bars: ComputedAttendanceBar3D[];
} {
  const measured = classes.filter(
    (item): item is DashboardClassAttendance & { percent: number } =>
      item.percent !== null && !Number.isNaN(item.percent),
  );

  const totalPages = Math.max(1, Math.ceil(measured.length / pageSize));
  const safePage = Math.min(Math.max(0, pageIndex), totalPages - 1);
  const slice = measured.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const span = slice.length * BAR_STEP_X;
  const podiumWidth = Math.max(2.4, span + 0.6);

  const bars: ComputedAttendanceBar3D[] = slice.map((item, idx) => {
    const clampedPercent = Math.max(0, Math.min(100, item.percent));
    const zone: Exclude<AttendanceZone, null> = item.zone ?? 'aman';
    return {
      id: item.id,
      label: item.label,
      short: item.short,
      percent: item.percent,
      risk: item.risk,
      held: item.held,
      present: item.present,
      zone,
      targetHeight: Math.max((clampedPercent / 100) * BAR_MAX_HEIGHT, 0.04),
      xPosition: (idx + 0.5) * BAR_STEP_X - span / 2,
      palette: ZONE_3D_PALETTES[zone],
    };
  });

  return {
    measuredCount: measured.length,
    totalPages,
    safePage,
    podiumWidth,
    bars,
  };
}

export function computeThresholdHeight3D(threshold: number): number {
  const clamped = Math.max(0, Math.min(100, threshold));
  return (clamped / 100) * BAR_MAX_HEIGHT;
}

export interface SystemBeaconMetrics {
  workerOnline: boolean;
  workerHost: string | null;
  criticalAlerts: number;
  warningAlerts: number;
  totalOpenAlerts: number;
  todaySuccessRuns: number;
  todayFailedRuns: number;
  beaconColor: string;
  orbitNodeCount: number;
}

/**
 * Mengekstrak status nyata worker APScheduler dan jumlah alert terbuka dari payload
 * AdminDashboardData untuk suar pemantauan sistem 3D (tanpa status/angka rekayasa).
 */
export function computeSystemBeaconMetrics(
  automation: AdminDashboardData['automation'],
  alerts: AdminDashboardData['alerts'],
): SystemBeaconMetrics {
  const criticalAlerts = alerts.counts.critical;
  const warningAlerts = alerts.counts.warning;
  const totalOpenAlerts = criticalAlerts + warningAlerts + alerts.counts.information;
  const workerOnline = automation.worker.online;

  const beaconColor =
    criticalAlerts > 0
      ? '#ef4444'
      : !workerOnline || warningAlerts > 0
        ? '#f59e0b'
        : '#10b981';

  return {
    workerOnline,
    workerHost: automation.worker.host,
    criticalAlerts,
    warningAlerts,
    totalOpenAlerts,
    todaySuccessRuns: automation.today.success ?? 0,
    todayFailedRuns: automation.today.failed ?? 0,
    beaconColor,
    // Jumlah cincin/satelit dibatasi maksimal 6 agar ringan, proporsional terhadap alert kritis+peringatan nyata.
    orbitNodeCount: Math.min(6, criticalAlerts + warningAlerts),
  };
}
