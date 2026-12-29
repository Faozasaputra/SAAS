import { useQueryClient } from '@tanstack/react-query';
import { BellRing, Camera, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, FactsList, Notice } from '@/components/ui/Card';
import { RadioCardGroup, Switch } from '@/components/ui/Controls';
import { ConfirmDialog } from '@/components/ui/Modal';
import { ChangePasswordCard } from '@/features/authentication/ChangePasswordCard';
import {
  ProfilePhotoModal,
  validatePhotoFileMeta,
} from '@/features/authentication/ProfilePhotoModal';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/authService';
import { queryKeys } from '@/services/queryKeys';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useToastStore } from '@/stores/toastStore';
import type { CurrentUser, MotionMode, ThemeMode, UserPreferences } from '@/types/domain';
import { ROLE_LABELS } from '@/types/rbac';
import { formatDateTime } from '@/utils/format';

const THEME_OPTIONS = [
  { value: 'sistem' as const, label: 'Ikuti perangkat', description: 'Menyesuaikan tema sistem operasi' },
  { value: 'terang' as const, label: 'Terang', description: 'Permukaan bersih dan cerah' },
  { value: 'gelap' as const, label: 'Gelap', description: 'Nyaman di ruang bercahaya redup' },
];

const MOTION_OPTIONS = [
  { value: 'aktif' as const, label: 'Aktif', description: 'Transisi, grafik, dan animasi penuh' },
  { value: 'minimal' as const, label: 'Minimal', description: 'Gerakan ringkas saat halaman dimuat' },
  { value: 'nonaktif' as const, label: 'Nonaktif', description: 'Tanpa animasi sama sekali' },
];

function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export default function ProfilePage() {
  const { user, persistPreferences } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [confirmDeletePhoto, setConfirmDeletePhoto] = useState(false);
  const [isDeletingPhoto, setIsDeletingPhoto] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<
    NotificationPermission | 'unsupported'
  >(getBrowserNotificationPermission);

  const theme = usePreferencesStore((s) => s.theme);
  const motion = usePreferencesStore((s) => s.motion);
  const sound = usePreferencesStore((s) => s.sound);
  const browser = usePreferencesStore((s) => s.browser);
  const systemReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pushToast = useToastStore((s) => s.pushToast);

  useEffect(() => {
    if (justUnlocked && user && !user.must_change_password) {
      navigate('/', { replace: true });
    }
  }, [justUnlocked, user, navigate]);

  if (!user) return null;

  if (user.must_change_password) {
    return (
      <div className="mx-auto max-w-xl space-y-5">
        <PageHeader
          title="Ganti kata sandi"
          description="Perbarui kata sandi sementara Anda sebelum melanjutkan."
        />
        <ChangePasswordCard onTemporaryUnlocked={() => setJustUnlocked(true)} />
      </div>
    );
  }

  const syncUserPhotoInCache = (nextPhoto: string | null) => {
    queryClient.setQueryData<CurrentUser | null>(queryKeys.auth.me(), (prev) =>
      prev ? { ...prev, photo: nextPhoto } : prev,
    );
  };

  const handlePhotoChosen = (chosen: File | undefined) => {
    if (!chosen) return;
    const metaErr = validatePhotoFileMeta(chosen);
    if (metaErr) {
      pushToast({ title: metaErr, variant: 'danger' });
      return;
    }
    setPhotoFile(chosen);
  };

  const handleDeletePhoto = async () => {
    setIsDeletingPhoto(true);
    try {
      await authService.deleteProfilePhoto();
      syncUserPhotoInCache(null);
      setConfirmDeletePhoto(false);
      pushToast({ title: 'Foto profil dihapus.', variant: 'success' });
    } catch (error) {
      pushToast({
        title: 'Gagal menghapus foto profil',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setIsDeletingPhoto(false);
    }
  };

  const handlePreferenceUpdate = async (changes: Partial<UserPreferences>) => {
    try {
      await persistPreferences(changes);
    } catch (error) {
      pushToast({
        title: 'Gagal menyimpan preferensi ke server',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    }
  };

  const handleBrowserToggle = async (enabled: boolean) => {
    if (enabled && typeof window !== 'undefined' && typeof window.Notification !== 'undefined') {
      if (window.Notification.permission === 'default') {
        try {
          const result = await window.Notification.requestPermission();
          setBrowserPermission(result);
          if (result !== 'granted') {
            await handlePreferenceUpdate({ browser: false });
            return;
          }
        } catch {
          setBrowserPermission(getBrowserNotificationPermission());
        }
      } else {
        setBrowserPermission(window.Notification.permission);
      }
    }
    await handlePreferenceUpdate({ browser: enabled });
  };

  const identityItems: Array<readonly [string, string | number]> = [];
  if (user.identity && 'nim' in user.identity) {
    identityItems.push(
      ['NIM', user.identity.nim],
      ['Angkatan', user.identity.entry_year],
      ['Program studi', user.identity.program],
      ['Semester', user.identity.semester ?? 'Belum bisa ditentukan'],
      ['Email', user.identity.email ?? '-'],
    );
  } else if (user.identity && 'nidn' in user.identity) {
    identityItems.push(
      ['NIDN', user.identity.nidn],
      ['Program studi', user.identity.program],
      ['Email', user.identity.email ?? '-'],
    );
  } else {
    identityItems.push(['Email', user.email ?? '-']);
  }
  identityItems.push(
    ['Nama pengguna', user.username],
    ['Login terakhir', formatDateTime(user.last_login_at)],
  );

  const permissionDescription =
    {
      granted: 'Browser ini sudah mengizinkan notifikasi.',
      denied: 'Browser memblokir notifikasi. Ubah izin situs ini di pengaturan browser.',
      unsupported: 'Browser ini tidak mendukung notifikasi.',
      default: 'Browser ini belum memberi izin.',
    }[browserPermission];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profil"
        description="Kelola identitas akun, foto profil, keamanan kata sandi, dan preferensi tampilan Anda."
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <Card padded className="space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              <Avatar name={user.full_name} photo={user.photo} size="xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold text-ink">
                    {user.identity?.name ?? user.full_name}
                  </h2>
                  <Badge variant="brand">{ROLE_LABELS[user.role]}</Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Camera className="h-3.5 w-3.5" />}
                    onClick={() => photoInputRef.current?.click()}
                  >
                    {user.photo ? 'Ganti foto' : 'Unggah foto'}
                  </Button>
                  {user.photo && (
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={() => setConfirmDeletePhoto(true)}
                    >
                      Hapus foto
                    </Button>
                  )}
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png"
                    aria-label="Pilih foto profil"
                    className="sr-only"
                    onChange={(event) => {
                      handlePhotoChosen(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                </div>
                <p className="text-xs text-ink-muted">
                  JPG, JPEG, atau PNG. Anda bisa memotong foto sebelum menyimpan.
                </p>
              </div>
            </div>
            <FactsList items={identityItems} className="sm:grid-cols-2 lg:grid-cols-2" />
          </Card>

          <ChangePasswordCard />
        </div>

        <Card padded id="preferensi" className="space-y-6 self-start">
          <CardHeader
            title="Tampilan dan peringatan"
            description="Pilihan disimpan pada akun Anda dan berlaku di seluruh perangkat."
          />

          <RadioCardGroup
            name="theme-mode"
            legend="Tema"
            value={theme}
            options={THEME_OPTIONS}
            onChange={(next: ThemeMode) => void handlePreferenceUpdate({ theme: next })}
          />

          <RadioCardGroup
            name="motion-mode"
            legend="Animasi"
            value={motion}
            options={MOTION_OPTIONS}
            onChange={(next: MotionMode) => void handlePreferenceUpdate({ motion: next })}
          />

          {systemReducedMotion && (
            <Notice variant="info">
              Perangkat Anda meminta gerakan dikurangi, jadi animasi tetap dimatikan.
            </Notice>
          )}

          <div className="divide-y divide-line border-t border-line pt-2">
            <Switch
              label="Suara peringatan"
              description="Nada pendek, sekali untuk setiap peringatan baru."
              checked={sound}
              onChange={(checked) => void handlePreferenceUpdate({ sound: checked })}
            />
            <Switch
              label="Notifikasi browser"
              description="Muncul saat tab SAAS sedang tidak dibuka."
              checked={browser}
              onChange={(checked) => void handleBrowserToggle(checked)}
            />
          </div>

          <div className="space-y-2 rounded-xl border border-line bg-sunken/50 p-3.5 text-xs text-ink-muted">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{permissionDescription}</span>
              {browserPermission === 'default' && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<BellRing className="h-3.5 w-3.5" />}
                  onClick={() => void handleBrowserToggle(true)}
                >
                  Izinkan di browser ini
                </Button>
              )}
            </div>
            <p>
              Suara dan notifikasi bekerja selama halaman SAAS terbuka. Browser mengizinkan suara
              setelah Anda mengeklik halaman satu kali.
            </p>
          </div>
        </Card>
      </div>

      <ProfilePhotoModal
        file={photoFile}
        onClose={() => setPhotoFile(null)}
        onSaved={(nextPhoto) => syncUserPhotoInCache(nextPhoto)}
      />

      <ConfirmDialog
        open={confirmDeletePhoto}
        onClose={() => setConfirmDeletePhoto(false)}
        onConfirm={() => void handleDeletePhoto()}
        isLoading={isDeletingPhoto}
        title="Hapus foto profil"
        message="Foto akan dihapus dan diganti inisial nama Anda."
        confirmLabel="Hapus foto"
      />
    </div>
  );
}
