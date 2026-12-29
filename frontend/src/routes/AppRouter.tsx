import { ServerCrash } from 'lucide-react';
import { Suspense, lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { createBrowserRouter, Link, RouterProvider, useRouteError } from 'react-router-dom';
import { PageSkeleton } from '@/components/ui/Skeleton';
import DashboardPage from '@/pages/DashboardPage';
import LoginPage from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/RouteStatusPages';
import type { Permission } from '@/types/rbac';
import { GuestOnlyRoute, PermissionGuard, ProtectedAppShell } from './ProtectedRoute';

const AlertsPage = lazy(() => import('@/pages/AlertsPage'));
const StudentsPage = lazy(() => import('@/pages/StudentsPage'));
const StudentDetailPage = lazy(() => import('@/pages/StudentDetailPage'));
const LecturersPage = lazy(() => import('@/pages/LecturersPage'));
const LecturerDetailPage = lazy(() => import('@/pages/LecturerDetailPage'));
const CoursesPage = lazy(() => import('@/pages/CoursesPage'));
const ClassesPage = lazy(() => import('@/pages/ClassesPage'));
const ClassDetailPage = lazy(() => import('@/pages/ClassDetailPage'));
const AssignmentsPage = lazy(() => import('@/pages/AssignmentsPage'));
const AssignmentDetailPage = lazy(() => import('@/pages/AssignmentDetailPage'));
const GradesPage = lazy(() => import('@/pages/GradesPage'));
const AttendancePage = lazy(() => import('@/pages/AttendancePage'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));
const ReportsPage = lazy(() => import('@/pages/ReportsPage'));
const AutomationPage = lazy(() => import('@/pages/AutomationPage'));
const UsersPage = lazy(() => import('@/pages/UsersPage'));
const LogsPage = lazy(() => import('@/pages/LogsPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));

function RouteErrorBoundary() {
  const error = useRouteError();
  const message =
    error instanceof Error ? error.message : 'Terjadi kesalahan saat memuat tampilan.';
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-6 text-center text-ink">
      <ServerCrash className="h-10 w-10 text-red-600 dark:text-red-400" aria-hidden="true" />
      <h1 className="font-display text-2xl font-bold">Tampilan tidak dapat dimuat</h1>
      <p className="max-w-md text-sm text-ink-muted">{message}</p>
      <Link
        to="/"
        className="inline-flex min-h-10 items-center rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-hover"
      >
        Kembali ke dashboard
      </Link>
    </main>
  );
}

function lazyGuarded(
  permission: Permission,
  Component: LazyExoticComponent<ComponentType>,
) {
  return (
    <PermissionGuard permission={permission}>
      <Suspense fallback={<PageSkeleton />}>
        <Component />
      </Suspense>
    </PermissionGuard>
  );
}

export const appRoutes = [
  {
    path: '/login',
    element: (
      <GuestOnlyRoute>
        <LoginPage />
      </GuestOnlyRoute>
    ),
    errorElement: <RouteErrorBoundary />,
  },
  {
    element: <ProtectedAppShell />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        path: '/',
        element: (
          <PermissionGuard permission="dashboard.read">
            <DashboardPage />
          </PermissionGuard>
        ),
      },
      {
        path: '/alert',
        element: lazyGuarded('alerts.read', AlertsPage),
      },
      {
        path: '/mahasiswa',
        element: lazyGuarded('students.list', StudentsPage),
      },
      {
        path: '/mahasiswa/:studentId',
        element: lazyGuarded('students.read', StudentDetailPage),
      },
      {
        path: '/dosen',
        element: lazyGuarded('lecturers.write', LecturersPage),
      },
      {
        path: '/dosen/:lecturerId',
        element: lazyGuarded('lecturers.read', LecturerDetailPage),
      },
      {
        path: '/mata-kuliah',
        element: lazyGuarded('courses.read', CoursesPage),
      },
      {
        path: '/kelas',
        element: lazyGuarded('classes.read', ClassesPage),
      },
      {
        path: '/kelas/:classId',
        element: lazyGuarded('classes.read', ClassDetailPage),
      },
      {
        path: '/tugas',
        element: lazyGuarded('assignments.read', AssignmentsPage),
      },
      {
        path: '/tugas/:assignmentId',
        element: lazyGuarded('assignments.read', AssignmentDetailPage),
      },
      {
        path: '/nilai',
        element: lazyGuarded('grades.read', GradesPage),
      },
      {
        path: '/presensi',
        element: lazyGuarded('attendance.read', AttendancePage),
      },
      {
        path: '/notifikasi',
        element: lazyGuarded('notifications.read', NotificationsPage),
      },
      {
        path: '/laporan',
        element: lazyGuarded('reports.read', ReportsPage),
      },
      {
        path: '/otomatisasi',
        element: lazyGuarded('automation.manage', AutomationPage),
      },
      {
        path: '/pengguna',
        element: lazyGuarded('users.manage', UsersPage),
      },
      {
        path: '/log',
        element: lazyGuarded('logs.read', LogsPage),
      },
      {
        path: '/pengaturan',
        element: lazyGuarded('settings.manage', SettingsPage),
      },
      {
        path: '/profil',
        element: (
          <Suspense fallback={<PageSkeleton />}>
            <ProfilePage />
          </Suspense>
        ),
      },
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
];

export function createAppBrowserRouter() {
  return createBrowserRouter(appRoutes, {
    future: {
      v7_relativeSplatPath: true,
    },
  });
}

const browserRouter = createAppBrowserRouter();

export function AppRouter() {
  return <RouterProvider router={browserRouter} future={{ v7_startTransition: true }} />;
}
