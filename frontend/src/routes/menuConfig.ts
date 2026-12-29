import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  CheckSquare,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutGrid,
  SlidersHorizontal,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Permission } from '@/types/rbac';

export interface NavItemConfig {
  url: string;
  name: string;
  icon: LucideIcon;
  permission: Permission;
  group: 'Ringkasan' | 'Akademik' | 'Operasional' | 'Sistem';
}

/**
 * Konfigurasi navigasi berdasarkan peran, disinkronkan 1:1 dengan MENU di application/routes/pages.py.
 * Seluruh path URL berbahasa Indonesia dipertahankan identik demi kompatibilitas deep-link database.
 */
export const NAVIGATION_ITEMS: readonly NavItemConfig[] = [
  { url: '/', name: 'Dashboard', icon: LayoutGrid, permission: 'dashboard.read', group: 'Ringkasan' },
  { url: '/alert', name: 'Alert', icon: AlertTriangle, permission: 'alerts.read', group: 'Ringkasan' },
  { url: '/mahasiswa', name: 'Mahasiswa', icon: Users, permission: 'students.list', group: 'Akademik' },
  { url: '/dosen', name: 'Dosen', icon: UserCheck, permission: 'lecturers.write', group: 'Akademik' },
  { url: '/mata-kuliah', name: 'Mata kuliah', icon: BookOpen, permission: 'courses.read', group: 'Akademik' },
  { url: '/kelas', name: 'Kelas', icon: Layers, permission: 'classes.read', group: 'Akademik' },
  { url: '/tugas', name: 'Tugas', icon: ClipboardCheck, permission: 'assignments.read', group: 'Akademik' },
  { url: '/nilai', name: 'Nilai', icon: GraduationCap, permission: 'grades.read', group: 'Akademik' },
  { url: '/presensi', name: 'Presensi', icon: CheckSquare, permission: 'attendance.read', group: 'Akademik' },
  { url: '/laporan', name: 'Laporan', icon: FileSpreadsheet, permission: 'reports.read', group: 'Operasional' },
  { url: '/otomatisasi', name: 'Otomatisasi', icon: Clock, permission: 'automation.manage', group: 'Operasional' },
  { url: '/notifikasi', name: 'Notifikasi', icon: Bell, permission: 'notifications.read', group: 'Operasional' },
  { url: '/pengguna', name: 'Pengguna', icon: KeyRound, permission: 'users.manage', group: 'Sistem' },
  { url: '/log', name: 'Log aktivitas', icon: Activity, permission: 'logs.read', group: 'Sistem' },
  { url: '/pengaturan', name: 'Pengaturan', icon: SlidersHorizontal, permission: 'settings.manage', group: 'Sistem' },
] as const;

export function buildMenuGroups(grantedPermissions: ReadonlySet<Permission>): Record<string, NavItemConfig[]> {
  const groups: Record<string, NavItemConfig[]> = {};
  for (const item of NAVIGATION_ITEMS) {
    if (grantedPermissions.has(item.permission)) {
      groups[item.group] ??= [];
      groups[item.group].push(item);
    }
  }
  return groups;
}
