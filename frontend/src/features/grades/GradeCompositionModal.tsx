import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { WeightDistributionBar, type WeightPartItem } from '@/components/ui/Meters';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { ApiError } from '@/services/errorHandler';
import { gradeService } from '@/services/gradeService';
import { queryKeys } from '@/services/queryKeys';
import { useToastStore } from '@/stores/toastStore';
import type { ComponentKind, GradeComponent } from '@/types/domain';
import { formatNumber, parseLocaleDecimal } from '@/utils/format';

const COMPONENT_KIND_OPTIONS: ReadonlyArray<{ value: ComponentKind; label: string }> = [
  { value: 'tugas', label: 'Tugas' },
  { value: 'uts', label: 'UTS' },
  { value: 'uas', label: 'UAS' },
  { value: 'lainnya', label: 'Lainnya' },
];

interface DraftPart {
  localKey: string;
  id: number | null;
  name: string;
  kind: ComponentKind;
  weightText: string;
}

export interface GradeCompositionModalProps {
  open: boolean;
  onClose: () => void;
  classInfo: { id: number; label: string };
  initialComponents: readonly GradeComponent[];
}

export function GradeCompositionModal({
  open,
  onClose,
  classInfo,
  initialComponents,
}: GradeCompositionModalProps) {
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.pushToast);
  const [rows, setRows] = useState<DraftPart[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    setRows(
      initialComponents.map((part, idx) => ({
        localKey: `existing-${part.id}-${idx}`,
        id: part.id,
        name: part.name,
        kind: part.kind,
        weightText: String(part.weight).replace('.', ','),
      })),
    );
  }, [open, initialComponents]);

  const parsedRows = rows.map((row) => {
    const num = parseLocaleDecimal(row.weightText);
    return {
      ...row,
      weightNum: num !== null && !Number.isNaN(num) && num > 0 ? num : 0,
      validWeight: num !== null && !Number.isNaN(num) && num >= 0.01 && num <= 100,
    };
  });

  const totalWeight =
    Math.round(parsedRows.reduce((sum, item) => sum + item.weightNum, 0) * 100) / 100;
  const allNamed = parsedRows.length > 0 && parsedRows.every((r) => r.name.trim().length > 0);
  const allWeightsValid = parsedRows.every((r) => r.validWeight);
  const isReadyToSave = totalWeight === 100 && allNamed && allWeightsValid;

  const previewParts: WeightPartItem[] = parsedRows
    .filter((item) => item.weightNum > 0)
    .map((item) => ({
      name: item.name.trim() || 'Tanpa nama',
      weight: item.weightNum,
    }));
  if (totalWeight < 100 && totalWeight >= 0) {
    previewParts.push({
      name: 'Sisa',
      weight: Math.round((100 - totalWeight) * 100) / 100,
      rest: true,
    });
  }

  const statusCaption =
    totalWeight === 100
      ? 'Total bobot 100%. Siap disimpan.'
      : totalWeight < 100
        ? `Total bobot ${formatNumber(totalWeight)}%. Kurang ${formatNumber(100 - totalWeight)}%.`
        : `Total bobot ${formatNumber(totalWeight)}%. Lebih ${formatNumber(totalWeight - 100)}%.`;

  const saveMutation = useMutation({
    mutationFn: () =>
      gradeService.saveClassComponents(classInfo.id, {
        items: parsedRows.map((row) => ({
          id: row.id,
          name: row.name.trim(),
          kind: row.kind,
          weight: row.weightNum,
        })),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.grades.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.assignments.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      pushToast({ title: 'Komposisi nilai disimpan.', variant: 'success' });
      onClose();
    },
    onError: (error) => {
      const msg =
        error instanceof ApiError
          ? (error.firstFieldMessage ?? error.message)
          : 'Gagal menyimpan komposisi nilai.';
      setErrorMessage(msg);
    },
  });

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        localKey: `new-${Date.now()}-${prev.length}`,
        id: null,
        name: '',
        kind: 'tugas',
        weightText: '',
      },
    ]);
  };

  const updateRow = (localKey: string, patch: Partial<DraftPart>) => {
    setRows((prev) =>
      prev.map((item) => (item.localKey === localKey ? { ...item, ...patch } : item)),
    );
  };

  const removeRow = (localKey: string) => {
    setRows((prev) => prev.filter((item) => item.localKey !== localKey));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Komposisi nilai ${classInfo.label}`}
      description="Komposisi ini hanya berlaku untuk kelas ini. Total bobot harus 100%."
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <span role="status" className="text-xs font-medium text-ink-muted">
            {statusCaption}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose} disabled={saveMutation.isPending}>
              Batal
            </Button>
            <Button
              variant="brand"
              disabled={!isReadyToSave}
              isLoading={saveMutation.isPending}
              onClick={() => {
                setErrorMessage(null);
                saveMutation.mutate();
              }}
            >
              Simpan komposisi
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {errorMessage && (
          <Notice variant="danger" role="alert">
            {errorMessage}
          </Notice>
        )}

        {previewParts.length > 0 && <WeightDistributionBar parts={previewParts} />}

        <div className="space-y-3">
          {rows.map((row) => (
            <div
              key={row.localKey}
              className="grid grid-cols-1 items-end gap-3 rounded-xl border border-line bg-sunken/40 p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-5">
                <Input
                  label="Nama"
                  required
                  maxLength={60}
                  value={row.name}
                  onChange={(e) => updateRow(row.localKey, { name: e.target.value })}
                />
              </div>
              <div className="sm:col-span-3">
                <Select
                  label="Jenis"
                  required
                  options={COMPONENT_KIND_OPTIONS}
                  value={row.kind}
                  onChange={(e) =>
                    updateRow(row.localKey, { kind: e.target.value as ComponentKind })
                  }
                />
              </div>
              <div className="sm:col-span-3">
                <Input
                  label="Bobot (%)"
                  required
                  inputMode="decimal"
                  value={row.weightText}
                  onChange={(e) => updateRow(row.localKey, { weightText: e.target.value })}
                />
              </div>
              <div className="flex justify-end sm:col-span-1">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Hapus komponen ${row.name || 'baru'}`}
                  onClick={() => removeRow(row.localKey)}
                >
                  <Trash2 className="h-4 w-4 text-red-600 dark:text-red-400" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={addRow}
          >
            Tambah komponen
          </Button>
        </div>
      </div>
    </Modal>
  );
}
