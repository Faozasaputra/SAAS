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
import { PassStatusBadge } from '@/components/ui/Badge';
import { useAuth } from '@/hooks/useAuth';
import { gradeService } from '@/services/gradeService';
import { queryKeys } from '@/services/queryKeys';
import type { GradeRow } from '@/types/domain';
import { formatNumber } from '@/utils/format';

export default function GradesPage() {
  const { role } = useAuth();
  const isStudent = role === 'mahasiswa';

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');

  const gradesQuery = useQuery({
    queryKey: queryKeys.grades.list(),
    queryFn: () => gradeService.list(),
  });

  const allRows = gradesQuery.data?.data ?? [];
  const componentsByClass = gradesQuery.data?.meta.components ?? {};

  const classOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const row of allRows) {
      map.set(row.class_id, row.class_label);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([id, label]) => ({ value: String(id), label }));
  }, [allRows]);

  const filteredByClass = useMemo(
    () =>
      classFilter ? allRows.filter((row) => row.class_id === Number(classFilter)) : allRows,
    [allRows, classFilter],
  );

  const paginated = useMemo(
    () =>
      paginateLocalRows(filteredByClass, {
        page,
        perPage: 20,
        query: search,
        matchQuery: (row, q) =>
          `${row.name} ${row.nim} ${row.class_label}`.toLowerCase().includes(q),
      }),
    [filteredByClass, page, search],
  );

  const formatBreakdown = (row: GradeRow): string => {
    const parts = componentsByClass[String(row.class_id)] ?? [];
    if (parts.length === 0) return '-';
    return parts
      .map((part) => {
        const val = row.scores[String(part.id)] ?? null;
        return `${part.name} ${val === null ? 'belum ada' : formatNumber(val)}`;
      })
      .join(', ');
  };

  const columns: ReadonlyArray<DataTableColumn<GradeRow>> = [
    ...(!isStudent
      ? [
          {
            id: 'name',
            header: 'Nama',
            isLead: true,
            cell: (row: GradeRow) => (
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
          } satisfies DataTableColumn<GradeRow>,
        ]
      : []),
    {
      id: 'class',
      header: 'Kelas',
      isLead: isStudent,
      cell: (row) => (
        <Link
          to={`/kelas/${row.class_id}#nilai`}
          className="font-semibold text-ink hover:text-brand hover:underline"
        >
          {row.class_label}
        </Link>
      ),
    },
    {
      id: 'breakdown',
      header: 'Nilai komponen',
      wide: true,
      cell: (row) => <span className="text-xs text-ink-muted">{formatBreakdown(row)}</span>,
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
      cell: (row) => <PassStatusBadge isPassed={row.is_passed} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nilai"
        description={
          isStudent
            ? 'Nilai akhir muncul setelah semua komponen dinilai.'
            : 'Setiap kelas memiliki komposisi nilainya sendiri. Buka kelas untuk mengisi nilai atau mengatur komposisi.'
        }
      />

      <DataTable
        data={paginated.rows}
        columns={columns}
        getRowId={(row) => String(row.enrollment_id)}
        isLoading={gradesQuery.isLoading}
        isFetching={gradesQuery.isFetching}
        error={gradesQuery.error}
        onRetry={() => {
          void gradesQuery.refetch();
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
              ]
        }
        meta={paginated.meta}
        onPageChange={setPage}
        emptyTitle="Belum ada nilai di semester aktif"
      />
    </div>
  );
}
