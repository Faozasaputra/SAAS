import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { AssignmentFormModal } from '@/features/assignments/AssignmentFormModal';
import { AssignmentTableSection } from '@/features/assignments/AssignmentTableSection';
import { ClassPickerModal } from '@/features/assignments/assignmentHelpers';
import { useAuth } from '@/hooks/useAuth';
import { classService } from '@/services/classService';
import { useToastStore } from '@/stores/toastStore';
import type { AcademicClass } from '@/types/domain';

export default function AssignmentsPage() {
  const { role, can } = useAuth();
  const isStudent = role === 'mahasiswa';
  const canWrite = can('assignments.write');
  const pushToast = useToastStore((s) => s.pushToast);
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTodo: '' | 'true' | 'false' = searchParams.has('periksa')
    ? 'true'
    : searchParams.has('selesai')
      ? 'false'
      : '';

  const [classPickerOpen, setClassPickerOpen] = useState(false);
  const [chosenClass, setChosenClass] = useState<{ id: number; label: string } | null>(null);
  const [isCheckingSingleClass, setIsCheckingSingleClass] = useState(false);

  const startCreateFlow = async () => {
    setIsCheckingSingleClass(true);
    try {
      const activeClasses = await classService.listActiveAll();
      if (activeClasses.length === 0) {
        pushToast({ title: 'Belum ada kelas di semester aktif.', variant: 'warning' });
        return;
      }
      if (activeClasses.length === 1) {
        const only = activeClasses[0]!;
        setChosenClass({ id: only.id, label: only.label });
        return;
      }
      setClassPickerOpen(true);
    } catch (error) {
      pushToast({
        title: 'Gagal memuat daftar kelas',
        description: error instanceof Error ? error.message : undefined,
        variant: 'danger',
      });
    } finally {
      setIsCheckingSingleClass(false);
    }
  };

  useEffect(() => {
    if (!isStudent && canWrite && searchParams.has('buat')) {
      const next = new URLSearchParams(searchParams);
      next.delete('buat');
      setSearchParams(next, { replace: true });
      void startCreateFlow();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tugas"
        description={
          isStudent
            ? 'Diurutkan dari batas waktu terdekat.'
            : 'Setiap tugas menempel pada satu pertemuan. Bobotnya masuk ke komponen penilaian kelas.'
        }
        actions={
          !isStudent && canWrite ? (
            <Button
              variant="brand"
              isLoading={isCheckingSingleClass}
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => void startCreateFlow()}
            >
              Buat tugas
            </Button>
          ) : undefined
        }
      />

      <AssignmentTableSection initialTodo={initialTodo} />

      {!isStudent && canWrite && (
        <>
          <ClassPickerModal
            open={classPickerOpen}
            onClose={() => setClassPickerOpen(false)}
            onPick={(klass: AcademicClass) =>
              setChosenClass({ id: klass.id, label: klass.label })
            }
          />
          <AssignmentFormModal
            open={Boolean(chosenClass)}
            onClose={() => setChosenClass(null)}
            classInfo={chosenClass}
          />
        </>
      )}
    </div>
  );
}
