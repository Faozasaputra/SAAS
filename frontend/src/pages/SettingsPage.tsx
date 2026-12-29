import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { UnsavedSaveBar } from '@/components/forms/UnsavedSaveBar';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, Notice } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Controls';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/States';
import { ApiError } from '@/services/errorHandler';
import { queryKeys } from '@/services/queryKeys';
import { systemService } from '@/services/systemService';
import { useToastStore } from '@/stores/toastStore';
import type { SystemSettingItem } from '@/types/domain';
import { parseLocaleDecimal } from '@/utils/format';

const SETTING_GROUPS: ReadonlyArray<{
  key: SystemSettingItem['group'];
  title: string;
  description: string;
}> = [
  {
    key: 'aplikasi',
    title: 'Aplikasi',
    description: 'Nama ini tampil di menu dan laporan.',
  },
  {
    key: 'nilai',
    title: 'Komposisi bawaan',
    description:
      'Dipakai saat kelas baru dibuat. Total harus 100%. Dosen mengatur komposisi kelasnya sendiri di tab Nilai.',
  },
  {
    key: 'presensi',
    title: 'Presensi',
    description: 'Dipakai untuk rekap dan peringatan.',
  },
  {
    key: 'notifikasi',
    title: 'Notifikasi',
    description: 'Alamat server email diatur di berkas .env.',
  },
  {
    key: 'sistem',
    title: 'Sistem',
    description: 'Jadwal job diatur di halaman Otomatisasi.',
  },
];

interface DraftScaleRow {
  localKey: string;
  letter: string;
  minScoreText: string;
  is_passing: boolean;
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings.all,
    queryFn: systemService.getSettings,
  });

  const [valuesByKey, setValuesByKey] = useState<Record<string, string>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [scales, setScales] = useState<DraftScaleRow[]>([]);
  const [scaleBannerError, setScaleBannerError] = useState<string | null>(null);

  useEffect(() => {
    if (!settingsQuery.data) return;
    const nextValues: Record<string, string> = {};
    for (const item of settingsQuery.data.items) {
      nextValues[item.key] = item.value;
    }
    setValuesByKey(nextValues);
    setFieldErrors({});

    setScales(
      settingsQuery.data.scales.map((sc, idx) => ({
        localKey: `scale-${sc.letter}-${idx}`,
        letter: sc.letter,
        minScoreText: String(sc.min_score).replace('.', ','),
        is_passing: sc.is_passing,
      })),
    );
  }, [settingsQuery.data, settingsQuery.dataUpdatedAt]);

  const saveSettingsMutation = useMutation({
    mutationFn: () => {
      const items = (settingsQuery.data?.items ?? []).map((item) => ({
        key: item.key,
        value: valuesByKey[item.key] ?? item.value,
      }));
      return systemService.saveSettings(items);
    },
    onSuccess: async (res) => {
      setFieldErrors({});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.settings.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.auth.me() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.alerts.all }),
      ]);
      pushToast({
        title: res.changed.length > 0 ? 'Pengaturan disimpan.' : 'Tidak ada perubahan.',
        variant: 'success',
      });
    },
    onError: (error) => {
      if (error instanceof ApiError && Object.keys(error.fields).length > 0) {
        setFieldErrors(error.fields);
      }
      pushToast({
        title: 'Gagal menyimpan pengaturan',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    },
  });

  const saveScalesMutation = useMutation({
    mutationFn: () => {
      const payload = scales.map((row) => {
        const parsed = parseLocaleDecimal(row.minScoreText);
        return {
          letter: row.letter.trim(),
          min_score: parsed !== null && !Number.isNaN(parsed) ? parsed : -1,
          is_passing: row.is_passing,
        };
      });
      return systemService.saveGradeScales(payload);
    },
    onSuccess: async (res) => {
      setScaleBannerError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.settings.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.grades.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      pushToast({
        title: `Kategori disimpan. ${res.recalculated} nilai disesuaikan.`,
        variant: 'success',
      });
    },
    onError: (error) => {
      const msg =
        error instanceof ApiError
          ? (error.firstFieldMessage ?? error.message)
          : 'Gagal menyimpan kategori nilai huruf.';
      setScaleBannerError(msg);
    },
  });

  if (settingsQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (settingsQuery.isError || !settingsQuery.data) {
    return (
      <ErrorState
        error={settingsQuery.error}
        onRetry={() => {
          void settingsQuery.refetch();
        }}
      />
    );
  }

  const allItems = settingsQuery.data.items;

  return (
    <div className="space-y-6">
      <PageHeader title="Pengaturan" />

      {/* 5 Grup Pengaturan Sistem */}
      <Card className="overflow-hidden">
        <div className="divide-y divide-line">
          {SETTING_GROUPS.map((group) => {
            const groupItems = allItems.filter((item) => item.group === group.key);
            if (groupItems.length === 0) return null;

            return (
              <div
                key={group.key}
                className="grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-12"
              >
                <div className="lg:col-span-4">
                  <h2 className="font-display text-base font-semibold text-ink">
                    {group.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {group.description}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
                  {groupItems.map((item) => {
                    const currentVal = valuesByKey[item.key] ?? item.value;
                    const err = fieldErrors[item.key];

                    if (item.type === 'bool') {
                      return (
                        <div key={item.key} className="sm:col-span-2">
                          <Checkbox
                            label={item.label}
                            checked={currentVal === 'true'}
                            error={err}
                            onChange={(e) =>
                              setValuesByKey((prev) => ({
                                ...prev,
                                [item.key]: String(e.target.checked),
                              }))
                            }
                          />
                        </div>
                      );
                    }

                    if (item.type === 'choice') {
                      return (
                        <Select
                          key={item.key}
                          label={item.label}
                          value={currentVal}
                          error={err}
                          options={item.options.map((opt) => ({
                            value: opt,
                            label: opt.charAt(0).toUpperCase() + opt.slice(1),
                          }))}
                          onChange={(e) =>
                            setValuesByKey((prev) => ({
                              ...prev,
                              [item.key]: e.target.value,
                            }))
                          }
                        />
                      );
                    }

                    return (
                      <Input
                        key={item.key}
                        label={item.label}
                        value={currentVal}
                        error={err}
                        inputMode={
                          item.type === 'int'
                            ? 'numeric'
                            : item.type === 'dec'
                              ? 'decimal'
                              : undefined
                        }
                        onChange={(e) =>
                          setValuesByKey((prev) => ({
                            ...prev,
                            [item.key]: e.target.value,
                          }))
                        }
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <UnsavedSaveBar
          statusText="Perubahan berlaku setelah disimpan."
          submitLabel="Simpan pengaturan"
          isLoading={saveSettingsMutation.isPending}
          onSave={() => saveSettingsMutation.mutate()}
        />
      </Card>

      {/* Editor Kategori Nilai Huruf */}
      <Card padded className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="font-display text-base font-semibold text-ink">
            Kategori nilai huruf
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Nilai awal hanya contoh, bukan aturan resmi kampus. Sesuaikan dengan pedoman akademik
            Anda.
          </p>
        </div>

        <div className="space-y-4 lg:col-span-8">
          {scaleBannerError && (
            <Notice variant="danger" role="alert">
              {scaleBannerError}
            </Notice>
          )}

          <div className="space-y-3">
            {scales.map((row) => (
              <div
                key={row.localKey}
                className="grid grid-cols-1 items-end gap-3 rounded-xl border border-line bg-sunken/40 p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-3">
                  <Input
                    label="Huruf"
                    maxLength={3}
                    value={row.letter}
                    onChange={(e) =>
                      setScales((prev) =>
                        prev.map((item) =>
                          item.localKey === row.localKey
                            ? { ...item, letter: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                </div>

                <div className="sm:col-span-4">
                  <Input
                    label="Nilai minimal"
                    inputMode="decimal"
                    value={row.minScoreText}
                    onChange={(e) =>
                      setScales((prev) =>
                        prev.map((item) =>
                          item.localKey === row.localKey
                            ? { ...item, minScoreText: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                </div>

                <div className="pb-2 sm:col-span-3">
                  <Checkbox
                    label="Lulus"
                    checked={row.is_passing}
                    onChange={(e) =>
                      setScales((prev) =>
                        prev.map((item) =>
                          item.localKey === row.localKey
                            ? { ...item, is_passing: e.target.checked }
                            : item,
                        ),
                      )
                    }
                  />
                </div>

                <div className="flex justify-end pb-1 sm:col-span-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Hapus kategori ${row.letter || 'baru'}`}
                    onClick={() =>
                      setScales((prev) =>
                        prev.filter((item) => item.localKey !== row.localKey),
                      )
                    }
                  >
                    <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() =>
                setScales((prev) => [
                  ...prev,
                  {
                    localKey: `new-scale-${Date.now()}-${prev.length}`,
                    letter: '',
                    minScoreText: '0',
                    is_passing: false,
                  },
                ])
              }
            >
              Tambah kategori
            </Button>
            <Button
              variant="brand"
              size="sm"
              isLoading={saveScalesMutation.isPending}
              onClick={() => saveScalesMutation.mutate()}
            >
              Simpan kategori
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
