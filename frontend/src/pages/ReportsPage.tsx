import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/States';
import { useAuth } from '@/hooks/useAuth';
import { classService } from '@/services/classService';
import { queryKeys } from '@/services/queryKeys';
import { reportService } from '@/services/reportService';
import { useToastStore } from '@/stores/toastStore';
import type { ExportFormat, ReportKind } from '@/types/domain';

interface ReportDefinition {
  kind: ReportKind;
  title: string;
  description: string;
  staffAccessible?: boolean;
  filterableByClass?: boolean;
}

const REPORT_DEFINITIONS: readonly ReportDefinition[] = [
  {
    kind: 'nilai',
    title: 'Laporan nilai',
    description:
      'Nilai setiap komponen, nilai akhir, huruf, status lulus atau gagal, dan ringkasan kelas.',
    staffAccessible: true,
    filterableByClass: true,
  },
  {
    kind: 'presensi',
    title: 'Laporan presensi',
    description:
      'Jumlah hadir, izin, sakit, alpa, persentase kehadiran, dan status terhadap batas.',
    staffAccessible: true,
    filterableByClass: true,
  },
  {
    kind: 'mahasiswa',
    title: 'Laporan mahasiswa',
    description: 'Seluruh data mahasiswa.',
  },
  {
    kind: 'dosen',
    title: 'Laporan dosen',
    description: 'Data dosen dan jumlah kelas semester aktif.',
  },
  {
    kind: 'alert',
    title: 'Laporan alert',
    description: 'Riwayat alert, prioritas, dan waktu selesai.',
  },
  {
    kind: 'otomatisasi',
    title: 'Laporan otomatisasi',
    description: 'Riwayat eksekusi job oleh worker.',
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ReportsPage() {
  const { can } = useAuth();
  const canSeeAllReports = can('reports.all');
  const pushToast = useToastStore((s) => s.pushToast);

  const [classSelections, setClassSelections] = useState<Record<string, string>>({});
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const classesQuery = useQuery({
    queryKey: queryKeys.classes.list({ active: true, per_page: 100 }),
    queryFn: () => classService.listActiveAll(),
  });

  const dailyQuery = useQuery({
    queryKey: queryKeys.reports.daily(),
    queryFn: reportService.listDailyReports,
    enabled: canSeeAllReports,
  });

  if (classesQuery.isLoading || (canSeeAllReports && dailyQuery.isLoading)) {
    return <PageSkeleton />;
  }

  if (classesQuery.isError) {
    return (
      <ErrorState
        error={classesQuery.error}
        onRetry={() => {
          void classesQuery.refetch();
        }}
      />
    );
  }

  const classes = classesQuery.data ?? [];
  const dailyFiles = dailyQuery.data ?? [];
  const visibleReports = REPORT_DEFINITIONS.filter(
    (item) => canSeeAllReports || item.staffAccessible,
  );

  const handleDownload = async (report: ReportDefinition, format: ExportFormat) => {
    const busyKey = `${report.kind}:${format}`;
    setDownloadingKey(busyKey);
    try {
      const pickedClass = report.filterableByClass
        ? classSelections[report.kind]
        : undefined;
      await reportService.downloadReport(
        report.kind,
        format,
        pickedClass ? Number(pickedClass) : undefined,
      );
      pushToast({ title: `${report.title} diunduh.`, variant: 'success' });
    } catch (error) {
      pushToast({
        title: `Gagal mengunduh ${report.title.toLowerCase()}`,
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDailyDownload = async (filename: string) => {
    const busyKey = `daily:${filename}`;
    setDownloadingKey(busyKey);
    try {
      await reportService.downloadDailyReport(filename);
      pushToast({ title: `${filename} diunduh.`, variant: 'success' });
    } catch (error) {
      pushToast({
        title: 'Gagal mengunduh laporan harian',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Laporan"
        description="Setiap unduhan tercatat di log aktivitas."
      />

      <Card className="divide-y divide-line">
        {visibleReports.map((item) => (
          <div
            key={item.kind}
            className="flex flex-col justify-between gap-4 px-5 py-4 lg:flex-row lg:items-center"
          >
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-base font-semibold text-ink">{item.title}</h2>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                {item.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {item.filterableByClass && (
                <select
                  aria-label={`Kelas untuk ${item.title.toLowerCase()}`}
                  value={classSelections[item.kind] ?? ''}
                  onChange={(e) =>
                    setClassSelections((prev) => ({
                      ...prev,
                      [item.kind]: e.target.value,
                    }))
                  }
                  className="min-h-9 rounded-lg border border-line-strong bg-elevated px-3 py-1.5 text-xs text-ink"
                >
                  <option value="">Semua kelas semester aktif</option>
                  {classes.map((klass) => (
                    <option key={klass.id} value={klass.id}>
                      {klass.label}
                    </option>
                  ))}
                </select>
              )}

              <Button
                variant="secondary"
                size="sm"
                aria-label={`${item.title} PDF`}
                isLoading={downloadingKey === `${item.kind}:pdf`}
                leftIcon={<FileText className="h-3.5 w-3.5" />}
                onClick={() => void handleDownload(item, 'pdf')}
              >
                PDF
              </Button>
              <Button
                variant="secondary"
                size="sm"
                aria-label={`${item.title} Excel`}
                isLoading={downloadingKey === `${item.kind}:xlsx`}
                leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                onClick={() => void handleDownload(item, 'xlsx')}
              >
                Excel
              </Button>
            </div>
          </div>
        ))}
      </Card>

      {canSeeAllReports && (
        <Card padded>
          <CardHeader title="Laporan harian" />
          {dailyFiles.length > 0 ? (
            <ul className="divide-y divide-line">
              {dailyFiles.map((file) => (
                <li
                  key={file.name}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <span className="block font-mono text-xs font-semibold text-ink">
                      {file.name}
                    </span>
                    <span className="text-[11px] text-ink-muted">
                      {formatBytes(file.size)}
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Unduh ${file.name}`}
                    isLoading={downloadingKey === `daily:${file.name}`}
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => void handleDailyDownload(file.name)}
                  >
                    Unduh
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-muted">
              Belum ada. Worker membuat laporan sesuai jadwal di halaman Otomatisasi.
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
