import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  DataTable,
  paginateLocalRows,
  type DataTableColumn,
} from '@/components/tables/DataTable';
import { Avatar } from '@/components/ui/Avatar';
import { PresenceMeter } from '@/components/ui/Meters';
import { Tabs } from '@/components/ui/Tabs';
import { AttendanceRosterTab } from '@/features/attendance/AttendanceRosterTab';
import { useAuth } from '@/hooks/useAuth';
import { attendanceService } from '@/services/attendanceService';
import { queryKeys } from '@/services/queryKeys';
import type { AttendanceZone, PresenceRow } from '@/types/domain';

const ZONE_FILTER_OPTIONS = [
  { value: 'kurang', label: 'Di bawah batas' },
  { value: 'mendekati', label: 'Mendekati batas' },
  { value: 'aman', label: 'Memenuhi batas' },
] as const;

function AttendanceRecapSection({ isStudent }: { isStudent: boolean }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [zoneFilter, setZoneFilter] = useState<Exclude<AttendanceZone, null> | ''>('');

  const recapQuery = useQuery({
    queryKey: queryKeys.attendance.recap(),
    queryFn: () => attendanceService.getRecap(),
  });

  const allRows = recapQuery.data ?? [];

  const classOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const row of allRows) {
      map.set(row.class_id, row.class_label);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([id, label]) => ({ value: String(id), label }));
  }, [allRows]);

  const prefiltered = useMemo(() => {
    return allRows.filter(
      (row) =>
        (!classFilter || row.class_id === Number(classFilter)) &&
        (!zoneFilter || row.zone === zoneFilter),
    );
  }, [allRows, classFilter, zoneFilter]);

  const paginated = useMemo(
    () =>
      paginateLocalRows(prefiltered, {
        page,
        perPage: 20,
        query: search,
        matchQuery: (row, q) =>
          `${row.name} ${row.nim} ${row.class_label}`.toLowerCase().includes(q),
      }),
    [prefiltered, page, search],
  );

  const columns: ReadonlyArray<DataTableColumn<PresenceRow>> = [
    ...(!isStudent
      ? [
          {
            id: 'name',
            header: 'Nama',
            isLead: true,
            cell: (row: PresenceRow) => (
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
          } satisfies DataTableColumn<PresenceRow>,
        ]
      : []),
    {
      id: 'class',
      header: 'Kelas',
      isLead: isStudent,
      cell: (row) => (
        <Link
          to={`/kelas/${row.class_id}#kehadiran`}
          className="font-semibold text-ink hover:text-brand hover:underline"
        >
          {row.class_label}
        </Link>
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
    <DataTable
      data={paginated.rows}
      columns={columns}
      getRowId={(row) => String(row.enrollment_id)}
      isLoading={recapQuery.isLoading}
      isFetching={recapQuery.isFetching}
      error={recapQuery.error}
      onRetry={() => {
        void recapQuery.refetch();
      }}
      searchValue={search}
      onSearchChange={(val) => {
        setSearch(val);
        setPage(1);
      }}
      searchPlaceholder={isStudent ? 'Cari kelas' : 'Cari nama, NIM, atau kelas'}
      filters={
        isStudent
          ? []
          : [
              {
                name: 'class_id',
                label: 'Semua kelas',
                value: classFilter,
                options: classOptions,
                onChange: (val) => {
                  setClassFilter(val);
                  setPage(1);
                },
              },
              {
                name: 'zone',
                label: 'Semua kondisi',
                value: zoneFilter,
                options: ZONE_FILTER_OPTIONS,
                onChange: (val) => {
                  setZoneFilter(val as Exclude<AttendanceZone, null> | '');
                  setPage(1);
                },
              },
            ]
      }
      meta={paginated.meta}
      onPageChange={setPage}
      emptyTitle="Belum ada peserta kelas di semester aktif"
    />
  );
}

export default function AttendancePage() {
  const { role } = useAuth();
  const isStudent = role === 'mahasiswa';
  const note =
    'Kehadiran = jumlah hadir dibagi pertemuan yang sudah berlangsung. Pertemuan mendatang dan yang batal tidak dihitung.';

  return (
    <div className="space-y-6">
      <PageHeader title="Presensi" description={note} />

      {isStudent ? (
        <AttendanceRecapSection isStudent />
      ) : (
        <Tabs
          syncHash
          defaultKey="daftar"
          items={[
            {
              key: 'daftar',
              label: 'Daftar hadir',
              content: <AttendanceRosterTab />,
            },
            {
              key: 'rekap',
              label: 'Rekap kehadiran',
              content: <AttendanceRecapSection isStudent={false} />,
            },
          ]}
        />
      )}
    </div>
  );
}
