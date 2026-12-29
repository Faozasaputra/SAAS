import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Card, CardHeader, FactsList } from '@/components/ui/Card';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { lecturerService } from '@/services/lecturerService';
import { queryKeys } from '@/services/queryKeys';

export default function LecturerDetailPage() {
  const { lecturerId } = useParams();
  const numericId = Number(lecturerId);

  const detailQuery = useQuery({
    queryKey: queryKeys.lecturers.detail(numericId),
    queryFn: () => lecturerService.getDetail(numericId),
    enabled: Number.isFinite(numericId) && numericId > 0,
  });

  if (detailQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        title="Gagal memuat detail dosen"
        error={detailQuery.error}
        onRetry={() => {
          void detailQuery.refetch();
        }}
      />
    );
  }

  const lecturer = detailQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader title={lecturer.name} description={`NIDN ${lecturer.nidn}`} />

      <Card padded className="space-y-5">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={lecturer.name} photo={lecturer.photo} size="xl" />
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-ink">{lecturer.name}</h2>
            <p className="text-sm text-ink-muted">{lecturer.email ?? 'Email belum diisi'}</p>
          </div>
        </div>

        <FactsList
          items={[
            ['NIDN', lecturer.nidn],
            ['Program studi', lecturer.program],
            ['Status', <StatusBadge key="st" status={lecturer.status} />],
            ['Telepon', lecturer.phone || '-'],
            ['Akun login', lecturer.has_account ? 'Ada' : 'Belum ada'],
          ]}
        />
      </Card>

      <Card padded>
        <CardHeader title="Kelas yang diampu" />
        {lecturer.classes.length > 0 ? (
          <ul className="divide-y divide-line">
            {lecturer.classes.map((klass) => (
              <li
                key={klass.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/kelas/${klass.id}`}
                    className="block font-semibold text-ink hover:text-brand hover:underline"
                  >
                    {klass.label}
                  </Link>
                  <span className="mt-0.5 block text-xs text-ink-muted">
                    {[klass.semester_name, klass.schedule, klass.room].filter(Boolean).join(', ')}
                  </span>
                </div>
                <Badge variant="neutral" dot={false}>
                  {klass.members} peserta
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Belum mengampu kelas" className="py-6" />
        )}
      </Card>
    </div>
  );
}
