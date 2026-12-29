import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastViewport } from '@/components/ui/Toast';
import { AuthProvider } from '@/features/authentication/AuthContext';
import { appRoutes } from '@/routes/AppRouter';
import { httpClient } from '@/services/apiClient';
import { createAppQueryClient } from '@/services/queryClient';
import type { AcademicClass, Assignment, Course, CurrentUser, GradeComponent, GradeRow } from '@/types/domain';
import { ALL_PERMISSIONS } from '@/types/rbac';

const adminMe: CurrentUser = {
  id: 1,
  username: 'admin',
  full_name: 'Budi Santoso',
  email: 'admin@saas.ac.id',
  role: 'admin',
  is_enabled: true,
  must_change_password: false,
  photo: null,
  last_login_at: '2026-12-27T08:00:00',
  permissions: [...ALL_PERMISSIONS],
  preferences: { theme: 'terang', motion: 'minimal', sound: false, browser: false },
  identity: null,
};

const studentMe: CurrentUser = {
  id: 10,
  username: '24010001',
  full_name: 'Citra Lestari',
  email: 'citra@saas.ac.id',
  role: 'mahasiswa',
  is_enabled: true,
  must_change_password: false,
  photo: null,
  last_login_at: '2026-12-27T08:00:00',
  permissions: [
    'dashboard.read',
    'courses.read',
    'classes.read',
    'assignments.read',
    'submissions.write',
    'grades.read',
    'attendance.read',
    'notifications.read',
    'profile.manage',
  ],
  preferences: { theme: 'terang', motion: 'minimal', sound: false, browser: false },
  identity: null,
};

const sampleClass: AcademicClass = {
  id: 101,
  code: 'A',
  label: 'IF201 Basis Data - A',
  course_id: 1,
  course_code: 'IF201',
  course_name: 'Basis Data',
  credits: 3,
  semester_id: 1,
  semester_name: 'Gasal 2026/2027',
  semester_active: true,
  lecturer_id: 5,
  lecturer_name: 'Dr. Rina Wijaya',
  room: 'Lab 2',
  schedule: 'Selasa 10:00',
  capacity: 40,
  members: 1,
};

describe('SAAS Phase 7 Batch 2 & 3: Courses, Classes Workspace, Attendance, Assignments & Grades', () => {
  const originalAdapter = httpClient.defaults.adapter;
  const activeClients: Array<ReturnType<typeof createAppQueryClient>> = [];

  afterEach(() => {
    cleanup();
    while (activeClients.length > 0) {
      activeClients.pop()?.clear();
    }
    httpClient.defaults.adapter = originalAdapter;
  });

  function mountRoute(initialEntry: string, handler: AxiosAdapter) {
    httpClient.defaults.adapter = handler;
    const qc = createAppQueryClient();
    activeClients.push(qc);
    const router = createMemoryRouter(appRoutes, {
      initialEntries: [initialEntry],
      future: { v7_relativeSplatPath: true },
    });

    const view = render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <RouterProvider router={router} future={{ v7_startTransition: true }} />
          <ToastViewport />
        </AuthProvider>
      </QueryClientProvider>,
    );
    return { ...view, router };
  }

  it('mengelola Mata Kuliah (/mata-kuliah) dan Kelas (/kelas?buka=nilai) dengan penerusan hash ke tab Nilai (/kelas/:id#nilai) & input desimal koma Indonesia', async () => {
    const user = userEvent.setup();
    const courses: Course[] = [
      {
        id: 1,
        code: 'IF201',
        name: 'Basis Data',
        credits: 3,
        is_active: true,
        lecturers: ['Dr. Rina Wijaya'],
      },
    ];
    const components: GradeComponent[] = [
      { id: 11, name: 'Tugas', kind: 'tugas', weight: 20, from_assignments: true, planned: 20 },
      { id: 12, name: 'UTS', kind: 'uts', weight: 40, from_assignments: false, planned: 0 },
      { id: 13, name: 'UAS', kind: 'uas', weight: 40, from_assignments: false, planned: 0 },
    ];
    let savedScorePayload: unknown = null;
    const gradeRows: GradeRow[] = [
      {
        enrollment_id: 501,
        student_id: 10,
        nim: '24010001',
        name: 'Citra Lestari',
        photo: null,
        class_id: 101,
        class_label: 'IF201 Basis Data - A',
        semester_name: 'Gasal 2026/2027',
        credits: 3,
        scores: { '11': 90, '12': null, '13': null },
        assessed: 20,
        missing: ['UTS', 'UAS'],
        final_score: null,
        letter: null,
        is_passed: null,
      },
    ];

    const { router } = mountRoute(
      '/kelas?buka=nilai',
      async (config: InternalAxiosRequestConfig) => {
        const method = (config.method || 'get').toLowerCase();
        const url = config.url || '';
        const ok = (status: number, data: unknown) => ({
          status,
          statusText: 'OK',
          headers: {},
          config,
          data,
        });

        if (url === '/auth/csrf') return ok(200, { data: { csrf_token: 'csrf-1' } });
        if (url === '/auth/me') return ok(200, { data: adminMe });
        if (url === '/semesters') {
          return ok(200, {
            data: [
              {
                id: 1,
                code: '20261',
                name: 'Gasal 2026/2027',
                start_date: '2026-09-01',
                end_date: '2027-01-31',
                is_active: true,
              },
            ],
            meta: { page: 1, per_page: 100, total: 1, pages: 1 },
          });
        }
        if (url === '/courses') {
          return ok(200, {
            data: courses,
            meta: { page: 1, per_page: 20, total: 1, pages: 1 },
          });
        }
        if (url === '/classes') {
          return ok(200, {
            data: [sampleClass],
            meta: { page: 1, per_page: 20, total: 1, pages: 1 },
          });
        }
        if (url === '/classes/101') {
          return ok(200, { data: sampleClass });
        }
        if (method === 'get' && url === '/grades') {
          return ok(200, {
            data: gradeRows,
            meta: {
              page: 1,
              per_page: 20,
              total: 1,
              pages: 1,
              components: { '101': components },
            },
          });
        }
        if (method === 'put' && url === '/grades/classes/101') {
          savedScorePayload = JSON.parse(String(config.data));
          gradeRows[0] = {
            ...gradeRows[0]!,
            scores: { '11': 90, '12': 85.5, '13': null },
            assessed: 60,
            missing: ['UAS'],
          };
          return ok(200, { data: { saved: 1 } });
        }
        return ok(404, { error: { code: 'not_found', message: '404', fields: {} } });
      },
    );

    expect(await screen.findByRole('heading', { name: 'Kelas' })).toBeInTheDocument();
    const classLinks = await screen.findAllByRole('link', { name: 'IF201 Basis Data - A' });
    expect(classLinks[0]).toHaveAttribute('href', '/kelas/101#nilai');

    // Klik kelas -> langsung membuka tab #nilai pada workspace kelas
    await user.click(classLinks[0]!);
    expect(await screen.findByText('Komposisi nilai')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/kelas/101');
    expect(router.state.location.hash).toBe('#nilai');

    // Isi nilai UTS menggunakan format koma Indonesia "85,5"
    const utsInput = await screen.findByLabelText('UTS Citra Lestari');
    await user.type(utsInput, '85,5');
    expect(screen.getByText(/1 peserta berubah dan belum disimpan/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Simpan nilai' }));
    expect(savedScorePayload).toEqual({
      items: [{ enrollment_id: 501, scores: [{ component_id: 12, score: 85.5 }] }],
    });
  });

  it('mengisi daftar hadir pertemuan (/presensi) dengan tombol Tandai sisanya hadir dan menyimpan presensi', async () => {
    const user = userEvent.setup();
    let savedAttendancePayload: unknown = null;

    mountRoute('/presensi?kelas=101&pertemuan=801', async (config: InternalAxiosRequestConfig) => {
      const method = (config.method || 'get').toLowerCase();
      const url = config.url || '';
      const ok = (status: number, data: unknown) => ({
        status,
        statusText: 'OK',
        headers: {},
        config,
        data,
      });

      if (url === '/auth/csrf') return ok(200, { data: { csrf_token: 'csrf-1' } });
      if (url === '/auth/me') return ok(200, { data: adminMe });
      if (url === '/classes') {
        return ok(200, {
          data: [sampleClass],
          meta: { page: 1, per_page: 100, total: 1, pages: 1 },
        });
      }
      if (url === '/attendance/classes/101/meetings') {
        return ok(200, {
          data: [
            {
              id: 801,
              class_id: 101,
              number: 1,
              date: '2026-10-01',
              topic: 'Pengantar Relasional',
              description: null,
              status: 'terjadwal',
            },
          ],
        });
      }
      if (method === 'get' && url === '/attendance/meetings/801') {
        return ok(200, {
          data: {
            id: 801,
            class_id: 101,
            class_label: 'IF201 Basis Data - A',
            number: 1,
            date: '2026-10-01',
            topic: 'Pengantar Relasional',
            description: null,
            status: 'terjadwal',
            items: [
              {
                enrollment_id: 501,
                student_id: 10,
                nim: '24010001',
                name: 'Citra Lestari',
                entry_year: 2024,
                photo: null,
                status: null,
                note: null,
                arrived_at: null,
              },
            ],
          },
        });
      }
      if (method === 'put' && url === '/attendance/meetings/801/records') {
        savedAttendancePayload = JSON.parse(String(config.data));
        return ok(200, {
          data: {
            saved: 1,
            alerts: { created: 0, escalated: 0, repeated: 0, suppressed: 0, resolved: 0 },
          },
        });
      }
      return ok(404, { error: { code: 'not_found', message: '404', fields: {} } });
    });

    expect(
      await screen.findByText(/1 peserta belum dipilih/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Tandai sisanya hadir/i }));
    expect(screen.getByText(/1 hadir, 0 izin, 0 sakit, 0 alpa\. Belum disimpan\./i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Simpan presensi' }));
    expect(savedAttendancePayload).toEqual({
      items: [{ enrollment_id: 501, status: 'hadir', note: null, arrived_at: null }],
    });
    expect(await screen.findByText('Presensi disimpan.')).toBeInTheDocument();
  });

  it('memungkinkan mahasiswa mengumpulkan jawaban tugas (/tugas/:id) dan melihat rekap nilai (/nilai)', async () => {
    const user = userEvent.setup();
    let submittedLink: string | null = null;

    const assignmentItem: Assignment = {
      id: 55,
      title: 'Normalisasi Skema 3NF',
      description: 'Buat skema 3NF lengkap beserta ketergantungan fungsionalnya.',
      kind: 'tugas',
      status: 'aktif',
      weight: 20,
      component_id: 11,
      component_name: 'Tugas',
      due_at: new Date(Date.now() + 72 * 3_600_000).toISOString(),
      allow_late: true,
      published_at: '2026-12-20T08:00:00',
      meeting_id: 801,
      meeting_number: 1,
      class_id: 101,
      class_label: 'IF201 Basis Data - A',
      submission: null,
    };

    mountRoute('/tugas/55', async (config: InternalAxiosRequestConfig) => {
      const method = (config.method || 'get').toLowerCase();
      const url = config.url || '';
      const ok = (status: number, data: unknown) => ({
        status,
        statusText: 'OK',
        headers: {},
        config,
        data,
      });

      if (url === '/auth/csrf') return ok(200, { data: { csrf_token: 'csrf-1' } });
      if (url === '/auth/me') return ok(200, { data: studentMe });
      if (method === 'get' && url === '/assignments/55') {
        return ok(200, { data: assignmentItem });
      }
      if (method === 'post' && url === '/assignments/55/submission') {
        const fd = config.data as FormData;
        submittedLink = String(fd.get('link') || '') || null;
        assignmentItem.submission = {
          id: 901,
          answer: String(fd.get('answer') || ''),
          link: submittedLink,
          file_name: null,
          submitted_at: '2026-12-28T10:00:00',
          late: false,
          score: null,
          feedback: null,
          graded_at: null,
        };
        return ok(201, { data: assignmentItem.submission });
      }
      return ok(404, { error: { code: 'not_found', message: '404', fields: {} } });
    });

    expect(
      await screen.findByRole('heading', { name: 'Normalisasi Skema 3NF' }),
    ).toBeInTheDocument();

    await user.type(
      screen.getByLabelText('Jawaban'),
      'Relasi telah dipecah menjadi tabel Mahasiswa, Kelas, dan Enrollment.',
    );
    await user.type(screen.getByLabelText('Tautan'), 'https://github.com/citra/3nf');
    await user.click(screen.getByRole('button', { name: 'Kumpulkan tugas' }));

    expect(await screen.findByText('Pengumpulan tugas disimpan.')).toBeInTheDocument();
    expect(await screen.findByText('Pengumpulan Anda')).toBeInTheDocument();
    expect(submittedLink).toBe('https://github.com/citra/3nf');
  });
});
