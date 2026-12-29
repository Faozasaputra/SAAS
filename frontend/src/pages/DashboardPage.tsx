import { PageSkeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/States';
import {
  AdminDashboard,
  LecturerDashboard,
  StudentDashboard,
} from '@/features/dashboard';
import { useAuth } from '@/hooks/useAuth';
import { useDashboardQuery } from '@/services/dashboardService';

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, isError, error, refetch } = useDashboardQuery();

  if (isLoading) {
    return <PageSkeleton />;
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Gagal memuat dashboard"
        error={error}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  if (data.role === 'admin') {
    return <AdminDashboard data={data} userFullName={user?.full_name} />;
  }

  if (data.role === 'dosen') {
    return <LecturerDashboard data={data} userFullName={user?.full_name} />;
  }

  return <StudentDashboard data={data} userFullName={user?.full_name} />;
}
