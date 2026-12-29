import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '@/features/authentication/AuthContext';
import { appRoutes } from '@/routes/AppRouter';
import { httpClient } from '@/services/apiClient';
import { createAppQueryClient } from '@/services/queryClient';
import type {
  AdminDashboardData,
  CurrentUser,
  DashboardData,
  LecturerDashboardData,
  StudentDashboardData,
} from '@/types/domain';

function makeUser(role: CurrentUser['role'], fullName: string): CurrentUser {
  return {
    id: 1,
    username: role,
    full_name: fullName,
    email: `${role}@saas.ac.id`,
    role,
    is_enabled: true,
    must_change_password: false,
    photo: null,
    last_login_at: '2026-12-27T08:00:00',
    permissions: ['dashboard.read', 'profile.manage'],
    preferences: { theme: 'terang', motion: 'minimal', sound: false, browser: false },
    identity: null,
  };
}

function renderDashboardWithMock(
  currentUser: CurrentUser,
  onDashboardRequest: () => { status: number; body: unknown },
) {
  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const url = config.url || '';
    const respond = (status: number, data: unknown) => {
      if (status >= 400) {
        throw Object.assign(new Error(`HTTP ${status}`), {
          isAxiosError: true,
          config,
          response: { status, statusText: String(status), headers: {}, config, data },
        });
      }
      return { status, statusText: 'OK', headers: {}, config, data };
    };

    if (url === '/auth/me') {
      return respond(200, { data: currentUser });
    }
    if (url === '/dashboard') {
      const res = onDashboardRequest();
      return respond(res.status, res.body);
    }
    return respond(404, { error: { code: 'not_found', message: 'Tidak ditemukan.', fields: {} } });
  };

  httpClient.defaults.adapter = adapter;

  const queryClient = createAppQueryClient();
  const router = createMemoryRouter(appRoutes, {
    initialEntries: ['/'],
    future: { v7_relativeSplatPath: true },
  });

  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} future={{ v7_startTransition: true }} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  activeQueryClients.push(queryClient);
  return view;
}

const activeQueryClients: Array<ReturnType<typeof createAppQueryClient>> = [];

describe('SAAS Phase 6: Role-Based Dashboards (Admin, Dosen, Mahasiswa)', () => {
  const originalAdapter = httpClient.defaults.adapter;

  afterEach(() => {
    cleanup();
    while (activeQueryClients.length > 0) {
      activeQueryClients.pop()?.clear();
    }
    httpClient.defaults.adapter = originalAdapter;
  });

  it('menampilkan Dashboard Administrator dengan data aktual kehadiran kelas, worker, alert, dan aktivitas sistem', async () => {
    const adminPayload: AdminDashboardData = {
      role: 'admin',
      semester: 'Gasal 2026/2027',
      threshold: 75,
      counts: { students: 148, lecturers: 18, courses: 24, classes: 32 },
      email: { pending: 3, retrying: 1, failed: 2, sent: 40 },
      attendance: {
        average: 84.6,
        at_risk: 5,
        classes: [
          {
            id: 101,
            label: 'IF201 Basis Data - A',
            short: 'IF201-A',
            risk: 1,
            held: 10,
            present: 9,
            percent: 90,
            zone: 'aman',
          },
          {
            id: 102,
            label: 'IF204 Jaringan Komputer - B',
            short: 'IF204-B',
            risk: 4,
            held: 10,
            present: 6,
            percent: 68.5,
            zone: 'kurang',
          },
        ],
        trend: [
          { meeting: 1, percent: 88 },
          { meeting: 2, percent: 84.6 },
        ],
      },
      grades: {
        total: 60,
        passed: 54,
        average: 81.25,
        letters: [
          { letter: 'A', count: 22 },
          { letter: 'B', count: 32 },
          { letter: 'D', count: 6 },
        ],
        classes: [{ id: 101, label: 'IF201 Basis Data - A', short: 'IF201-A', average: 83.4, total: 30 }],
      },
      alerts: {
        counts: { critical: 2, warning: 3, information: 1 },
        latest: [
          {
            id: 9,
            title: 'Kehadiran kritis pada IF204 Jaringan Komputer - B',
            message: '4 mahasiswa di bawah ambang 75%.',
            priority: 'critical',
            status: 'active',
            at: '2026-12-27T07:30:00',
          },
        ],
      },
      automation: {
        worker: {
          online: true,
          host: 'SAAS-NODE-01',
          started_at: '2026-12-27T06:00:00',
          last_beat_at: '2026-12-27T08:00:00',
        },
        today: { success: 12, failed: 1 },
        jobs: [
          {
            name: 'Pemeriksaan Peringatan Kehadiran',
            enabled: true,
            status: 'success',
            last: '2026-12-27T07:45:00',
            next: '2026-12-27T08:45:00',
          },
          {
            name: 'Pembersihan Cadangan Lama',
            enabled: false,
            status: null,
            last: null,
            next: null,
          },
        ],
      },
      activities: [
        {
          at: '2026-12-27T07:50:00',
          actor: 'Budi Santoso',
          text: 'Memperbarui batas minimum kehadiran menjadi 75%',
          category: 'crud',
        },
      ],
    };

    renderDashboardWithMock(makeUser('admin', 'Budi Santoso'), () => ({
      status: 200,
      body: { data: adminPayload },
    }));

    expect(await screen.findByRole('heading', { name: 'Halo, Budi' })).toBeInTheDocument();
    expect(screen.getByText('84,6%')).toBeInTheDocument();
    expect(
      screen.getByText(/5 peserta kelas berada di bawah batas 75%/i),
    ).toBeInTheDocument();

    // Visualisasi kehadiran per kelas & grafik perbandingan nilai antar kelas
    expect(screen.getAllByText('IF201 Basis Data - A').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('link', { name: /IF201 Basis Data - A/i })).toHaveAttribute(
      'href',
      '/kelas/101#kehadiran',
    );
    expect(screen.getByText('IF204 Jaringan Komputer - B')).toBeInTheDocument();
    expect(screen.getByText('4 berisiko')).toBeInTheDocument();

    // StatCards & pemantauan operasional
    expect(screen.getByText('148')).toBeInTheDocument();
    expect(screen.getByText('2 pengiriman gagal')).toBeInTheDocument();
    expect(screen.getByText('Worker aktif')).toBeInTheDocument();
    expect(screen.getByText(/Hari ini 12 eksekusi berhasil, 1 gagal/i)).toBeInTheDocument();
    expect(screen.getByText('54 dari 60 nilai akhir memenuhi syarat lulus.')).toBeInTheDocument();
    expect(
      screen.getByText('Memperbarui batas minimum kehadiran menjadi 75%'),
    ).toBeInTheDocument();
  });

  it('menampilkan Dashboard Dosen dengan pertemuan berikutnya, 6 akses cepat, dan daftar pekerjaan menunggu', async () => {
    const lecturerPayload: LecturerDashboardData = {
      role: 'dosen',
      semester: 'Gasal 2026/2027',
      threshold: 75,
      counts: { classes: 3, students: 92, courses: 2, review: 4, unfinished: 1 },
      attendance: {
        average: 89.2,
        at_risk: 1,
        classes: [
          {
            id: 201,
            label: 'IF301 Rekayasa Perangkat Lunak - A',
            short: 'IF301-A',
            risk: 1,
            held: 8,
            present: 7,
            percent: 89.2,
            zone: 'aman',
          },
        ],
        trend: [{ meeting: 1, percent: 89.2 }],
      },
      grades: {
        total: 30,
        passed: 29,
        average: 84.74,
        letters: [{ letter: 'A', count: 15 }],
        classes: [
          {
            id: 201,
            label: 'IF301 Rekayasa Perangkat Lunak - A',
            short: 'IF301-A',
            average: 84.7,
            total: 30,
          },
        ],
      },
      alerts: { counts: { critical: 0, warning: 1, information: 0 }, latest: [] },
      review: [
        {
          id: 55,
          title: 'Arsitektur Modul Akademik',
          class_label: 'IF301 Rekayasa Perangkat Lunak - A',
          waiting: 4,
          due_at: '2026-12-29T23:59:00',
        },
      ],
      unfinished: [
        {
          id: 801,
          class_id: 201,
          class_label: 'IF301 Rekayasa Perangkat Lunak - A',
          number: 6,
          date: '2026-12-20',
          topic: 'Pengujian Integrasi',
          schedule: 'Senin 08:00',
          room: 'Lab 3',
        },
      ],
      schedule: [
        {
          id: 802,
          class_id: 201,
          class_label: 'IF301 Rekayasa Perangkat Lunak - A',
          number: 7,
          date: '2026-12-28',
          topic: 'Review Desain',
          schedule: 'Senin 08:00',
          room: 'Lab 3',
        },
      ],
    };

    renderDashboardWithMock(makeUser('dosen', 'Rina Wijaya'), () => ({
      status: 200,
      body: { data: lecturerPayload },
    }));

    expect(await screen.findByRole('heading', { name: 'Halo, Rina' })).toBeInTheDocument();
    expect(
      screen.getByText('IF301 Rekayasa Perangkat Lunak - A, pertemuan 7'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Buka pertemuan/i })).toHaveAttribute(
      'href',
      '/kelas/201#pertemuan',
    );

    // 6 tautan akses cepat dosen sesuai rute asli
    expect(screen.getByRole('link', { name: 'Kelola pertemuan' })).toHaveAttribute(
      'href',
      '/kelas?buka=pertemuan',
    );
    expect(screen.getByRole('link', { name: 'Buat tugas' })).toHaveAttribute(
      'href',
      '/tugas?buat=1',
    );
    expect(screen.getByRole('link', { name: 'Input nilai' })).toHaveAttribute(
      'href',
      '/kelas?buka=nilai',
    );

    // Pekerjaan menunggu dosen
    expect(
      screen.getByRole('link', { name: 'Periksa 4 pengumpulan: Arsitektur Modul Akademik' }),
    ).toHaveAttribute('href', '/tugas/55');
    expect(
      screen.getByRole('link', {
        name: 'Isi presensi IF301 Rekayasa Perangkat Lunak - A, pertemuan 6',
      }),
    ).toHaveAttribute('href', '/presensi?kelas=201&pertemuan=801');
  });

  it('menampilkan Dashboard Mahasiswa dengan cincin progres, rincian mata kuliah (nilai lengkap vs menunggu komponen), dan tugas terdekat', async () => {
    const futureIso = new Date(Date.now() + 48 * 3_600_000).toISOString();
    const studentPayload: StudentDashboardData = {
      role: 'mahasiswa',
      semester: 'Gasal 2026/2027',
      threshold: 75,
      counts: { classes: 2, courses: 2, open: 1, submitted: 3, assignments: 4 },
      attendance: { average: 81.25, at_risk: 1, classes: [], trend: [] },
      grades: {
        total: 1,
        passed: 1,
        average: 87.5,
        letters: [{ letter: 'A', count: 1 }],
        classes: [],
      },
      alerts: { counts: { critical: 0, warning: 1, information: 0 }, latest: [] },
      courses: [
        {
          id: 301,
          label: 'IF201 Basis Data - A',
          schedule: 'Selasa 10:00',
          room: 'R-204',
          lecturer: 'Dr. Rina Wijaya',
          final_score: 87.5,
          letter: 'A',
          is_passed: true,
          assessed: 100,
          missing: [],
          percent: 90,
          zone: 'aman',
          held: 10,
          present: 9,
        },
        {
          id: 302,
          label: 'IF205 Sistem Operasi - B',
          schedule: 'Kamis 13:00',
          room: 'R-105',
          lecturer: 'Prof. Hendra',
          final_score: null,
          letter: null,
          is_passed: null,
          assessed: 65,
          missing: ['UAS'],
          percent: 72.5,
          zone: 'kurang',
          held: 8,
          present: 5,
        },
      ],
      assignments: [
        {
          id: 77,
          title: 'Laporan Praktikum Penjadwalan CPU',
          class_label: 'IF205 Sistem Operasi - B',
          due_at: futureIso,
          late: false,
        },
      ],
      schedule: [],
    };

    renderDashboardWithMock(makeUser('mahasiswa', 'Citra Lestari'), () => ({
      status: 200,
      body: { data: studentPayload },
    }));

    expect(await screen.findByRole('heading', { name: 'Halo, Citra' })).toBeInTheDocument();
    expect(
      screen.getByText(/Kehadiran Anda di bawah batas pada 1 mata kuliah/i),
    ).toBeInTheDocument();
    expect(screen.getByText('3/4')).toBeInTheDocument();

    // Mata kuliah dengan nilai akhir penuh vs menunggu komponen UAS
    expect(screen.getByText('IF201 Basis Data - A')).toBeInTheDocument();
    expect(screen.getByText('Lulus')).toBeInTheDocument();
    expect(screen.getByText('Menunggu UAS')).toBeInTheDocument();
    expect(screen.getByText('65%')).toBeInTheDocument();

    // Tugas terdekat
    expect(
      screen.getByRole('link', { name: 'Laporan Praktikum Penjadwalan CPU' }),
    ).toHaveAttribute('href', '/tugas/77');
    expect(screen.getByText(/hari lagi/i)).toBeInTheDocument();
  });

  it('menangani kegagalan API dengan ErrorState dan memulihkan tampilan empty state saat dicoba ulang', async () => {
    const user = userEvent.setup();
    let shouldFail = true;
    let attempts = 0;

    const emptyStudentPayload: DashboardData = {
      role: 'mahasiswa',
      semester: null,
      threshold: 75,
      counts: { classes: 0, courses: 0, open: 0, submitted: 0, assignments: 0 },
      attendance: { average: null, at_risk: 0, classes: [], trend: [] },
      grades: { total: 0, passed: 0, average: null, letters: [], classes: [] },
      alerts: { counts: { critical: 0, warning: 0, information: 0 }, latest: [] },
      courses: [],
      assignments: [],
      schedule: [],
    };

    renderDashboardWithMock(makeUser('mahasiswa', 'Damar Pratama'), () => {
      attempts += 1;
      if (shouldFail) {
        return {
          status: 500,
          body: {
            error: {
              code: 'internal_error',
              message: 'Koneksi basis data sedang sibuk.',
              fields: {},
            },
          },
        };
      }
      return { status: 200, body: { data: emptyStudentPayload } };
    });

    expect(await screen.findByText('Gagal memuat dashboard')).toBeInTheDocument();
    expect(screen.getByText('Koneksi basis data sedang sibuk.')).toBeInTheDocument();
    // 1 permintaan awal + 1 retry otomatis untuk HTTP 500
    expect(attempts).toBe(2);

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: /Coba lagi/i }));

    expect(await screen.findByRole('heading', { name: 'Halo, Damar' })).toBeInTheDocument();
    expect(screen.getByText('Belum ada semester aktif')).toBeInTheDocument();
    expect(screen.getByText('Anda belum terdaftar di kelas mana pun')).toBeInTheDocument();
    expect(screen.getByText('Tidak ada tugas yang menunggu')).toBeInTheDocument();
    expect(attempts).toBe(3);
  });
});
