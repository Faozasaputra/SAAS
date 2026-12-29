import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, Upload } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DataTable, type DataTableColumn } from '@/components/tables/DataTable';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { PresenceMeter } from '@/components/ui/Meters';
import { ClassFileImportModal } from '@/features/grades/ClassFileImportModal';
import { useAuth } from '@/hooks/useAuth';
import { attendanceService } from '@/services/attendanceService';
import { queryKeys } from '@/services/queryKeys';
import type { AcademicClass, PresenceRow } from '@/types/domain';

export function ClassAttendanceRecapTab({ klass }: { klass: AcademicClass }) {
  const { role, can } = useAuth();
  const isStudent = role === 'mahasiswa';
  const canImport = can('grades.write');
  const canWriteAttendance = can('attendance.write');
  const queryClient = useQueryClient();
  const [importOpen, setImportOpen] = useState(false);

  const recapQuery = useQuery({
    queryKey: queryKeys.attendance.recap({ class_id: klass.id }),
    queryFn: () => attendanceService.getRecap({ class_id: klass.id }),
  });

  const columns: ReadonlyArray<DataTableColumn<PresenceRow>> = [
    {
      id: 'name',
      header: 'Nama',
      isLead: true,
      cell: (row) => (
        <div className="flex items-center gap-3">
          <Avatar name={row.name} photo={row.photo} size="sm" />
          <div className="min-w-0">
            <Link
              to={`/mahasiswa/${row.student_id}`}
              className="block truncate font-semibold text-ink hover:text-brand hover:underline"
            >
              {row.name}
            </Link>
            <span className="block font-mono text-xs text-ink-muted">{row.nim}</span>
          </div>
        </div>
      ),
    },
    { id: 'held', header: 'Pertemuan', numeric: true, cell: (row) => row.held },
    { id: 'present', header: 'Hadir', numeric: true, cell: (row) => row.present },
    { id: 'izin', header: 'Izin', numeric: true, cell: (row) => row.izin },
    { id: 'sakit', header: 'Sakit', numeric: true, cell: (row) => row.sakit },
    { id: 'alpa', header: 'Alpa', numeric: true, cell: (row) => row.alpa },
    {
      id: 'percent',
      header: 'Kehadiran',
      numeric: true,
      cell: (row) => <PresenceMeter percent={row.percent} zone={row.zone} />,
    },
  ];

  return (
    <div className="space-y-4">
      <DataTable
        data={recapQuery.data ?? []}
        columns={columns}
        getRowId={(row) => String(row.enrollment_id)}
        isLoading={recapQuery.isLoading}
        isFetching={recapQuery.isFetching}
        error={recapQuery.error}
        onRetry={() => {
          void recapQuery.refetch();
        }}
        toolbarActions={
          !isStudent && (canWriteAttendance || canImport) ? (
            <>
              {canWriteAttendance && (
                <Link
                  to={`/presensi?kelas=${klass.id}`}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-elevated px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-sunken"
                >
                  <CheckSquare className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  Buka daftar hadir
                </Link>
              )}
              {canImport && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => setImportOpen(true)}
                >
                  Isi dari berkas
                </Button>
              )}
            </>
          ) : undefined
        }
        emptyTitle="Belum ada peserta"
      />

      {canImport && (
        <ClassFileImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          kind="presensi"
          classInfo={{ id: klass.id, label: klass.label }}
          onCommitted={() => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.attendance.all });
            void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
          }}
        />
      )}
    </div>
  );
}
