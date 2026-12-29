import { ChevronRight } from 'lucide-react';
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

export function Breadcrumb() {
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);

  if (segments.length === 0) {
    return (
      <nav aria-label="Breadcrumb" className="hidden text-xs font-medium text-ink-muted sm:block">
        <span className="font-semibold text-ink">Dashboard</span>
      </nav>
    );
  }

  return (
    <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-xs font-medium text-ink-muted sm:flex">
      <Link to="/" className="transition hover:text-ink">
        Dashboard
      </Link>
      {segments.map((segment, index) => {
        const path = `/${segments.slice(0, index + 1).join('/')}`;
        const isLast = index === segments.length - 1;
        const label = /^\d+$/.test(segment) ? 'Detail' : (SEGMENT_LABELS[segment] ?? segment);

        return (
          <span key={path} className="inline-flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
            {isLast ? (
              <span aria-current="page" className="max-w-[180px] truncate font-semibold text-ink">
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
    </nav>
  );
}
