import type { ReactNode } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { usePermission } from '@/hooks/usePermission';
import { useUiStore } from '@/stores/uiStore';
import type { CurrentUser, ThemeMode } from '@/types/domain';
import { cn } from '@/utils/cn';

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

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Langsung ke isi utama
      </a>

      <Sidebar permissions={permissions} institutionName={institutionName} />

      <div
        className={cn(
          'flex min-h-screen min-w-0 flex-col transition-[padding] duration-200',
          sidebarCollapsed ? 'lg:pl-sidebar-collapsed' : 'lg:pl-sidebar',
        )}
      >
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
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8"
        >
          {children ?? <Outlet />}
        </main>
      </div>
    </div>
  );
}
