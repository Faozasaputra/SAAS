import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, FactsList } from '@/components/ui/Card';
import { PageSkeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/States';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { AssignmentFormModal } from '@/features/assignments/AssignmentFormModal';
import { AssignmentTableSection } from '@/features/assignments/AssignmentTableSection';
import { ClassAttendanceRecapTab } from '@/features/classes/ClassAttendanceRecapTab';
import { ClassMeetingsTab } from '@/features/classes/ClassMeetingsTab';
import { ClassMembersTab } from '@/features/classes/ClassMembersTab';
import { ClassGradesTab } from '@/features/grades/ClassGradesTab';
import { useAuth } from '@/hooks/useAuth';
import { classService } from '@/services/classService';
import { queryKeys } from '@/services/queryKeys';

export default function ClassDetailPage() {
  const { classId } = useParams();
  const numericId = Number(classId);
  const { role, can } = useAuth();
  const isStudent = role === 'mahasiswa';
  const canWriteAssignments = can('assignments.write');
  const [createAssignmentOpen, setCreateAssignmentOpen] = useState(false);

  const classQuery = useQuery({
    queryKey: queryKeys.classes.detail(numericId),
    queryFn: () => classService.getDetail(numericId),
    enabled: Number.isFinite(numericId) && numericId > 0,
  });

  if (classQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (classQuery.isError || !classQuery.data) {
    return (
      <ErrorState
        title="Gagal memuat detail kelas"
        error={classQuery.error}
        onRetry={() => {
          void classQuery.refetch();
        }}
      />
    );
  }

  const klass = classQuery.data;

  const tabs: TabItem[] = [
    ...(!isStudent
      ? [
          {
            key: 'peserta',
            label: 'Peserta',
            content: <ClassMembersTab klass={klass} />,
          },
        ]
      : []),
    {
      key: 'pertemuan',
      label: 'Pertemuan',
      content: <ClassMeetingsTab klass={klass} />,
    },
    {
      key: 'tugas',
      label: 'Tugas',
      content: (
        <div className="space-y-4">
          {!isStudent && canWriteAssignments && (
            <div className="flex justify-end">
              <Button
                variant="brand"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => setCreateAssignmentOpen(true)}
              >
                Buat tugas
              </Button>
            </div>
          )}
          <AssignmentTableSection classId={klass.id} showClass={false} />
        </div>
      ),
    },
    {
      key: 'nilai',
      label: 'Nilai',
      content: <ClassGradesTab klass={klass} />,
    },
    {
      key: 'kehadiran',
      label: 'Rekap kehadiran',
      content: <ClassAttendanceRecapTab klass={klass} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={klass.label}
        description={`${klass.course_code}, ${klass.credits} SKS, ${klass.semester_name}`}
      />

      <Card padded>
        <FactsList
          items={[
            ['Dosen pengampu', klass.lecturer_name],
            ['Jadwal', klass.schedule || '-'],
            ['Ruang', klass.room || '-'],
            ['Peserta', `${klass.members} dari ${klass.capacity}`],
          ]}
        />
      </Card>

      <Tabs syncHash items={tabs} />

      {!isStudent && canWriteAssignments && (
        <AssignmentFormModal
          open={createAssignmentOpen}
          onClose={() => setCreateAssignmentOpen(false)}
          classInfo={{ id: klass.id, label: klass.label }}
        />
      )}
    </div>
  );
}
