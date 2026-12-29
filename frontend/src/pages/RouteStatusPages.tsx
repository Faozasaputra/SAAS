import { FileQuestion, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/States';
import { useAuth } from '@/hooks/useAuth';
import { ROLE_LABELS } from '@/types/rbac';

/**
 * Penampung route terverifikasi RBAC untuk modul yang dijadwalkan pada Fase 6 & Fase 7.
 * Tidak menampilkan angka atau tabel dummy sesuai aturan utama pengerjaan.
 */
export function ScheduledModulePage({
  title,
  description,
  targetPhase,
}: {
  title: string;
  description: string;
  targetPhase: string;
}) {
  const { user } = useAuth();

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={description}
        badge={user ? <Badge variant="brand">{ROLE_LABELS[user.role]}</Badge> : undefined}
      />
      <Card>
        <EmptyState
          icon={<Layers className="h-10 w-10 text-brand" aria-hidden="true" />}
          title={`Route ${title} telah terproteksi RBAC`}
          description={`Sesi dan hak akses peran Anda telah tervalidasi. Antarmuka data lengkap untuk modul ini diaktifkan pada ${targetPhase}.`}
        />
      </Card>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="py-10">
      <Card className="mx-auto max-w-lg">
        <EmptyState
          icon={<FileQuestion className="h-11 w-11 text-ink-muted" aria-hidden="true" />}
          title="Halaman tidak ditemukan (404)"
          description="Alamat yang Anda buka tidak tersedia atau sudah dipindahkan."
          action={
            <Link to="/">
              <Button variant="brand" size="sm">
                Buka dashboard
              </Button>
            </Link>
          }
        />
      </Card>
    </div>
  );
}
