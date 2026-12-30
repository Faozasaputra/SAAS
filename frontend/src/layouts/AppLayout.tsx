import { useEffect, type ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import { AmbientBackdrop } from '@/components/layout/AmbientBackdrop';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { usePermission } from '@/hooks/usePermission';
import { useUiStore } from '@/stores/uiStore';
import type { CurrentUser, ThemeMode } from '@/types/domain';

export interface AppLayoutProps {
  user: CurrentUser;
  institutionName?: string;
  onLogout: () => void;
  onPersistTheme?: (theme: ThemeMode) => void;
  searchSlot?: ReactNode;
  notificationSlot?: ReactNode;
  children?: ReactNode;
}

export function AppLayout({
  user,
  institutionName,
  onLogout,
  onPersistTheme,
  searchSlot,
  notificationSlot,
  children,
}: AppLayoutProps) {
  const { permissions } = usePermission(user);
  const sidebarCollapsed = useUiStore((s) => s.sidebarCollapsed);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.documentElement.dataset.role = user.role;
    return () => {
      delete document.documentElement.dataset.role;
    };
  }, [user.role]);

  return (
    <div
      data-sidebar={sidebarCollapsed ? 'collapsed' : 'expanded'}
      className="saas-shell bg-ambient-canvas relative min-h-dvh text-ink"
    >
      <AmbientBackdrop />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-brand-on"
      >
        Langsung ke isi utama
      </a>

      <Sidebar
        permissions={permissions}
        institutionName={institutionName}
        onLogout={onLogout}
      />

      <div className="saas-shell-content relative z-10 flex min-h-dvh min-w-0 flex-col transition-[padding-left] duration-200">
        <Topbar
          user={user}
          onLogout={onLogout}
          onPersistTheme={onPersistTheme}
          searchSlot={searchSlot}
          notificationSlot={notificationSlot}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1380px] flex-1 px-4 pb-24 pt-6 outline-none sm:px-6 md:pb-10 lg:px-10 lg:pt-8 mobile-landscape:pb-6 short-landscape:pt-4"
        >
          {children ?? <Outlet />}
        </main>
      </div>

      {!user.must_change_password && (
        <MobileBottomNav role={user.role} permissions={permissions} />
      )}
    </div>
  );
}
