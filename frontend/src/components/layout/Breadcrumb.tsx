import { ArrowLeft, ChevronRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

const SEGMENT_LABELS: Record<string, string> = {
  alert: 'Alert',
  mahasiswa: 'Mahasiswa',
  dosen: 'Dosen',
  'mata-kuliah': 'Mata kuliah',
  kelas: 'Kelas',
  tugas: 'Tugas',
  nilai: 'Nilai',
  presensi: 'Presensi',
  laporan: 'Laporan',
  otomatisasi: 'Otomatisasi',
  notifikasi: 'Notifikasi',
  pengguna: 'Pengguna',
  log: 'Log aktivitas',
  pengaturan: 'Pengaturan',
  profil: 'Profil',
};

function formatSegmentLabel(segment: string): string {
  if (/^\d+$/.test(segment)) {
    return `Rincian #${segment}`;
  }
  return SEGMENT_LABELS[segment] ?? segment;
}

export function Breadcrumb() {
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);

  if (segments.length === 0) {
    return (
      <nav aria-label="Breadcrumb" className="text-xs font-medium text-ink-muted sm:text-[13px]">
        <span className="font-semibold text-ink">Dashboard</span>
      </nav>
    );
  }

  const parentPath =
    segments.length > 1 ? `/${segments.slice(0, -1).join('/')}` : '/';
  const parentLabel =
    segments.length > 1
      ? formatSegmentLabel(segments[segments.length - 2]!)
      : 'Dashboard';
  const currentLabel = formatSegmentLabel(segments[segments.length - 1]!);

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      {/* Jejak ringkas satu tangan pada ponsel kecil (< sm) */}
      <div className="flex items-center gap-1.5 text-xs font-medium sm:hidden">
        <Link
          to={parentPath}
          aria-label={`Kembali ke ${parentLabel}`}
          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 py-1 font-semibold text-ink-muted transition hover:bg-sunken hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="max-w-[125px] truncate text-ink">{currentLabel}</span>
        </Link>
      </div>

      {/* Jejak lengkap pada layar >= sm */}
      <div className="hidden items-center gap-1.5 text-xs font-medium text-ink-muted sm:flex sm:text-[13px]">
        <Link to="/" className="transition hover:text-ink">
          Dashboard
        </Link>
        {segments.map((segment, index) => {
          const path = `/${segments.slice(0, index + 1).join('/')}`;
          const isLast = index === segments.length - 1;
          const label = formatSegmentLabel(segment);

          return (
            <span key={path} className="inline-flex items-center gap-1.5">
              <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
              {isLast ? (
                <span
                  aria-current="page"
                  className="max-w-[200px] truncate font-semibold text-ink"
                >
                  {label}
                </span>
              ) : (
                <Link to={path} className="transition hover:text-ink">
                  {label}
                </Link>
              )}
            </span>
          );
        })}
      </div>
    </nav>
  );
}
