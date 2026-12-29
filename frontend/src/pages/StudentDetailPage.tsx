import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Avatar } from '@/components/ui/Avatar';
import { PassStatusBadge, StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, FactsList } from '@/components/ui/Card';
import { PresenceMeter } from '@/components/ui/Meters';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/States';
import { GradeHistoryModal } from '@/features/grades/GradeHistoryModal';
import { queryKeys } from '@/services/queryKeys';
import { studentService } from '@/services/studentService';
import type { StudentClassRecord } from '@/types/domain';
import { formatNumber } from '@/utils/format';

export default function StudentDetailPage() {
  const { studentId } = useParams();
  const numericId = Number(studentId);
  const [historyTarget, setHistoryTarget] = useState<{
    enrollmentId: number;
    studentName: string;
    classLabel: string;
  } | null>(null);

  const detailQuery = useQuery({
    queryKey: queryKeys.students.detail(numericId),
    queryFn: () => studentService.getDetail(numericId),
    enabled: Number.isFinite(numericId) && numericId > 0,
  });

  if (detailQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        title="Gagal memuat detail mahasiswa"
        error={detailQuery.error}
        onRetry={() => {
          void detailQuery.refetch();
        }}
      />
    );
  }

  const student = detailQuery.data;

  const columns: ReadonlyArray<DataTableColumn<StudentClassRecord>> = [
    {
      id: 'class_label',
      header: 'Kelas',
      isLead: true,
      cell: (row) => (
        <div>
          <Link
            to={`/kelas/${row.class_id}`}
            className="font-semibold text-ink hover:text-brand hover:underline"
          >
            {row.class_label}
          </Link>
          <span className="mt-0.5 block text-xs text-ink-muted">{row.semester_name}</span>
        </div>
      ),
    },
    {
      id: 'attendance',
      header: 'Kehadiran',
      numeric: true,
      cell: (row) => <PresenceMeter percent={row.percent} zone={row.zone} />,
    },
    {
      id: 'final_score',
      header: 'Nilai akhir',
      numeric: true,
      cell: (row) => <strong className="font-bold">{formatNumber(row.final_score)}</strong>,
    },
    {
      id: 'letter',
      header: 'Huruf',
      cell: (row) => row.letter ?? '-',
    },
    {
      id: 'status',
      header: 'Status',
      cell: (row) => (
        <div className="space-y-1">
          <PassStatusBadge isPassed={row.is_passed} />
          {row.missing.length > 0 && (
            <span className="block text-xs text-ink-muted">
              Menunggu {row.missing.join(', ')}
            </span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Detail mahasiswa" description={`${student.name} · NIM ${student.nim}`} />

      <Card padded className="space-y-5">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={student.name} photo={student.photo} size="xl" />
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-ink">{student.name}</h2>
            <p className="text-sm text-ink-muted">{student.email ?? 'Email belum diisi'}</p>
          </div>
        </div>

        <FactsList
          items={[
            ['NIM', student.nim],
            ['Angkatan', student.entry_year],
            ['Program studi', student.program],
            ['Status', <StatusBadge key="st" status={student.status} />],
            ['Telepon', student.phone || '-'],
            ['Akun login', student.has_account ? 'Ada' : 'Belum ada'],
          ]}
        />
      </Card>

      <DataTable
        data={student.classes}
        columns={columns}
        getRowId={(row) => String(row.enrollment_id)}
        emptyTitle="Belum mengikuti kelas"
        renderActions={(row) => (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Riwayat nilai ${row.class_label}`}
            leftIcon={<History className="h-3.5 w-3.5" />}
            onClick={() =>
              setHistoryTarget({
                enrollmentId: row.enrollment_id,
                studentName: student.name,
                classLabel: row.class_label,
              })
            }
          >
            Riwayat
          </Button>
        )}
      />

      <GradeHistoryModal target={historyTarget} onClose={() => setHistoryTarget(null)} />
    </div>
  );
}
