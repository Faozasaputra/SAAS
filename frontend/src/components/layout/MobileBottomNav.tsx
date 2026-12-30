import {
  AlertTriangle,
  CheckSquare,
  ClipboardCheck,
  GraduationCap,
  Layers,
  LayoutGrid,
  Menu,
  type LucideIcon,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useUiStore } from '@/stores/uiStore';
import type { Permission, UserRole } from '@/types/rbac';
import { cn } from '@/utils/cn';

interface QuickTab {
  url: string;
  label: string;
  icon: LucideIcon;
  permission: Permission;
}

const ROLE_TABS: Record<UserRole, readonly QuickTab[]> = {
  mahasiswa: [
    { url: '/', label: 'Ringkasan', icon: LayoutGrid, permission: 'dashboard.read' },
    { url: '/kelas', label: 'Kelas', icon: Layers, permission: 'classes.read' },
    { url: '/tugas', label: 'Tugas', icon: ClipboardCheck, permission: 'assignments.read' },
    { url: '/nilai', label: 'Nilai', icon: GraduationCap, permission: 'grades.read' },
  ],
  dosen: [
    { url: '/', label: 'Ringkasan', icon: LayoutGrid, permission: 'dashboard.read' },
    { url: '/kelas', label: 'Kelas', icon: Layers, permission: 'classes.read' },
    { url: '/presensi', label: 'Presensi', icon: CheckSquare, permission: 'attendance.read' },
    { url: '/tugas', label: 'Tugas', icon: ClipboardCheck, permission: 'assignments.read' },
  ],
  admin: [
    { url: '/', label: 'Ringkasan', icon: LayoutGrid, permission: 'dashboard.read' },
    { url: '/alert', label: 'Alert', icon: AlertTriangle, permission: 'alerts.read' },
    { url: '/kelas', label: 'Kelas', icon: Layers, permission: 'classes.read' },
    { url: '/presensi', label: 'Presensi', icon: CheckSquare, permission: 'attendance.read' },
  ],
};

function isTabActive(pathname: string, url: string): boolean {
  if (url === '/') return pathname === '/';
  return pathname === url || pathname.startsWith(`${url}/`);
}

export interface MobileBottomNavProps {
  role: UserRole;
  permissions: ReadonlySet<Permission>;
}

/**
 * Navigasi bawah satu tangan khusus mode Portrait Smartphone (< 768px & bukan landscape).
 * Saat perangkat diputar ke Landscape, otomatis digantikan oleh Navigation Rail 72px di kiri
 * agar ruang baca vertikal tetap maksimal.
 */
export function MobileBottomNav({ role, permissions }: MobileBottomNavProps) {
  const location = useLocation();
  const mobileDrawerOpen = useUiStore((s) => s.mobileDrawerOpen);
  const setMobileDrawerOpen = useUiStore((s) => s.setMobileDrawerOpen);

  const tabs = ROLE_TABS[role].filter((item) => permissions.has(item.permission));

  return (
    <nav
      aria-label="Navigasi cepat seluler"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-lg md:hidden mobile-landscape:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-stretch px-1.5 py-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = isTabActive(location.pathname, tab.url);

          return (
            <li key={tab.url} className="flex">
              <Link
                to={tab.url}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-[52px] w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs font-semibold transition-colors',
                  active ? 'text-brand' : 'text-ink-muted hover:text-ink',
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 h-1 w-6 rounded-full bg-brand"
                  />
                )}
                <Icon
                  className={cn('h-5 w-5 shrink-0 transition-transform', active && 'scale-105')}
                  aria-hidden="true"
                />
                <span className="max-w-full truncate text-[11px] leading-tight">{tab.label}</span>
              </Link>
            </li>
          );
        })}

        <li className="flex">
          <button
            type="button"
            aria-expanded={mobileDrawerOpen}
            aria-label="Semua menu navigasi"
            onClick={() => setMobileDrawerOpen(true)}
            className={cn(
              'flex min-h-[52px] w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs font-semibold transition-colors',
              mobileDrawerOpen ? 'text-brand' : 'text-ink-muted hover:text-ink',
            )}
          >
            <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="text-[11px] leading-tight">Menu</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
