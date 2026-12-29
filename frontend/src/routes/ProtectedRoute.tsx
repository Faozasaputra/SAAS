import { ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { GlobalSearchModal } from '@/components/layout/GlobalSearchModal';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/States';
import { NotificationBellPopover } from '@/features/notifications/NotificationBellPopover';
import { useAuth } from '@/hooks/useAuth';
import { AppLayout } from '@/layouts/AppLayout';
import type { Permission } from '@/types/rbac';
import { safeNextPath } from '@/utils/format';

function SessionCheckingScreen() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas px-4 text-ink"
    >
      <BrandLogo size="lg" className="animate-pulse" />
      <p className="text-sm font-medium text-ink-muted">Memeriksa sesi keamanan...</p>
    </div>
  );
}

/**
 * Guard untuk halaman tamu (/login): bila pengguna sudah login, langsung alihkan ke tujuan aman.
 */
export function GuestOnlyRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <SessionCheckingScreen />;
  }

  if (user) {
    if (user.must_change_password) {
      return <Navigate to="/profil" replace />;
    }
    const params = new URLSearchParams(location.search);
    const target = safeNextPath(params.get('next'), '/');
    return <Navigate to={target} replace />;
  }

  return <>{children}</>;
}

/**
 * Guard untuk seluruh halaman terautentikasi:
 * 1. Memastikan sesi aktif (redirect ke /login?next=... bila belum login).
 * 2. Menangani kendala jaringan server dengan layar ErrorState + Coba Lagi.
 * 3. Memaksa redirect ke /profil apabila must_change_password === true (selaras dengan @page di Flask).
 * 4. Membungkus halaman dalam AppLayout role-based.
 */
export function ProtectedAppShell() {
  const { user, isLoading, sessionError, refetchSession, logout, persistTheme } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <SessionCheckingScreen />;
  }

  if (sessionError && !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <Card padded className="max-w-md">
          <ErrorState
            title="Server SAAS belum merespons"
            error={sessionError}
            onRetry={() => void refetchSession()}
          />
        </Card>
      </main>
    );
  }

  if (!user) {
    const currentFull = `${location.pathname}${location.search}${location.hash}`;
    const loginUrl =
      currentFull && currentFull !== '/'
        ? `/login?next=${encodeURIComponent(currentFull)}`
        : '/login';
    return <Navigate to={loginUrl} replace />;
  }

  if (user.must_change_password && location.pathname !== '/profil') {
    return <Navigate to="/profil" replace />;
  }

  return (
    <AppLayout
      user={user}
      institutionName={user.institution}
      onLogout={() => void logout()}
      onPersistTheme={persistTheme}
      notificationSlot={<NotificationBellPopover />}
    >
      <Outlet />
      <GlobalSearchModal />
    </AppLayout>
  );
}

/**
 * Guard RBAC per halaman: memastikan pengguna memiliki izin spesifik di matriks PERMISSIONS.
 * Menampilkan status HTTP 403 yang jelas bila peran tidak memiliki izin (selaras dengan error 403 Flask).
 */
export function PermissionGuard({
  permission,
  children,
}: {
  permission: Permission;
  children: ReactNode;
}) {
  const { can } = useAuth();

  if (!can(permission)) {
    return (
      <Card padded className="mx-auto my-8 max-w-lg text-center">
        <div className="flex flex-col items-center gap-3 py-6">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger-ink">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="font-display text-xl font-bold text-ink">Akses ditolak (403)</h1>
          <p className="text-sm text-ink-muted">
            Peran Anda tidak memiliki izin membuka halaman ini.
          </p>
          <div className="mt-2">
            <Link to="/">
              <Button variant="brand" size="sm">
                Buka dashboard
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  return <>{children}</>;
}
