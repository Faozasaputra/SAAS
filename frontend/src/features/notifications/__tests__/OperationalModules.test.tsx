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
import type { AlertItem, CurrentUser, NotificationItem } from '@/types/domain';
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
  preferences: { theme: 'terang', motion: 'minimal', sound: true, browser: false },
  identity: null,
};

describe('SAAS Phase 7 Batch 4 & 5: Alerts, Notifications, Global Search, Reports, Automation, Logs & Settings', () => {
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

  it('membuka otomatis modal detail Alert dari deep-link (/alert?id=9) dan menyelesaikannya dengan catatan penanganan', async () => {
    const user = userEvent.setup();
    let resolvedNote: string | null = null;
    const sampleAlert: AlertItem = {
      id: 9,
      rule: 'attendance_threshold',
      priority: 'critical',
      status: 'active',
      title: 'Kehadiran kritis pada IF204 Jaringan Komputer - B',
      message: '4 mahasiswa berada di bawah batas 75%.',
      class_id: 102,
      class_label: 'IF204 Jaringan Komputer - B',
      occurrences: 2,
      created_at: '2026-12-27T07:00:00',
      last_seen_at: '2026-12-27T08:00:00',
      acknowledged_by: null,
      acknowledged_at: null,
      resolved_by: null,
      resolved_at: null,
      resolution_note: null,
    };

    mountRoute('/alert?id=9', async (config: InternalAxiosRequestConfig) => {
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
      if (method === 'get' && url === '/alerts') {
        return ok(200, {
          data: [sampleAlert],
          meta: { page: 1, per_page: 20, total: 1, pages: 1 },
        });
      }
      if (method === 'get' && url === '/alerts/9') {
        return ok(200, { data: sampleAlert });
      }
      if (method === 'post' && url === '/alerts/9/resolve') {
        const body = JSON.parse(String(config.data));
        resolvedNote = body.note;
        sampleAlert.status = 'resolved';
        sampleAlert.resolution_note = body.note;
        return ok(200, { data: sampleAlert });
      }
      return ok(404, { error: { code: 'not_found', message: '404', fields: {} } });
    });

    // Modal detail alert terbuka otomatis dari ?id=9
    expect(await screen.findByText('2 kali')).toBeInTheDocument();

    const resolveButtons = screen.getAllByRole('button', { name: /^Selesaikan$/i });
    await user.click(resolveButtons[resolveButtons.length - 1]!);

    await user.type(
      await screen.findByLabelText(/Catatan penanganan/i),
      'Dosen wali sudah menghubungi 4 mahasiswa terkait.',
    );
    const submitResolveBtns = screen.getAllByRole('button', { name: /^Selesaikan$/i });
    await user.click(submitResolveBtns[submitResolveBtns.length - 1]!);

    expect(await screen.findByText('Alert diselesaikan.')).toBeInTheDocument();
    expect(resolvedNote).toBe('Dosen wali sudah menghubungi 4 mahasiswa terkait.');
  });

  it('mengelola Pusat Notifikasi (/notifikasi), popover lonceng Topbar, dan pencarian cepat GlobalSearch', async () => {
    const user = userEvent.setup();
    const inboxItems: NotificationItem[] = [
      {
        id: 31,
        priority: 'warning',
        title: 'Batas kehadiran mendekati ambang',
        body: 'Periksa rekap kehadiran kelas IF201.',
        link: '/presensi',
        category: 'kehadiran',
        source: 'Pemeriksa Otomatis',
        created_at: '2026-12-28T09:00:00',
        read_at: null,
      },
    ];

    mountRoute('/notifikasi', async (config: InternalAxiosRequestConfig) => {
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
      if (method === 'get' && url === '/notifications') {
        const unread = inboxItems.filter((i) => !i.read_at).length;
        return ok(200, {
          data: inboxItems,
          meta: {
            page: 1,
            per_page: 20,
            total: inboxItems.length,
            pages: 1,
            counts: { all: inboxItems.length, unread, read: inboxItems.length - unread },
          },
        });
      }
      if (method === 'post' && url === '/notifications/bulk') {
        inboxItems[0] = { ...inboxItems[0]!, read_at: '2026-12-28T10:00:00' };
        return ok(200, { data: { changed: 1 } });
      }
      if (method === 'get' && url === '/classes') {
        return ok(200, {
          data: [
            {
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
              members: 30,
            },
          ],
          meta: { page: 1, per_page: 4, total: 1, pages: 1 },
        });
      }
      if (url === '/students' || url === '/lecturers' || url === '/courses') {
        return ok(200, { data: [], meta: { page: 1, per_page: 4, total: 0, pages: 0 } });
      }
      return ok(404, { error: { code: 'not_found', message: '404', fields: {} } });
    });

    expect(
      await screen.findByText('Batas kehadiran mendekati ambang'),
    ).toBeInTheDocument();

    // Lonceng Topbar otomatis menyinkronkan jumlah unread = 1
    const bellBtn = await screen.findByRole('button', {
      name: 'Notifikasi, 1 belum dibaca',
    });
    expect(bellBtn).toBeInTheDocument();

    // Tandai semua dibaca
    await user.click(screen.getByRole('button', { name: 'Tandai semua dibaca' }));
    expect(
      await screen.findByText('Semua notifikasi ditandai dibaca.'),
    ).toBeInTheDocument();

    // Buka Pencarian Cepat dari Topbar
    await user.click(screen.getByRole('button', { name: 'Pencarian cepat' }));
    const searchInput = await screen.findByLabelText('Kata kunci pencarian global');
    await user.type(searchInput, 'Basis');
    expect(await screen.findByText('IF201 Basis Data - A')).toBeInTheDocument();
    await user.keyboard('{Escape}');
  });

  it('mengelola Otomatisasi (/otomatisasi), Pengaturan Sistem (/pengaturan), dan Log Aktivitas (/log)', async () => {
    const user = userEvent.setup();
    let triggeredJobId: number | null = null;
    let savedScalesCount = 0;

    const { router } = mountRoute(
      '/otomatisasi',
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
        if (method === 'get' && url === '/automation') {
          return ok(200, {
            data: {
              worker: {
                online: true,
                host: 'SAAS-WORKER-01',
                started_at: '2026-12-28T06:00:00',
                last_beat_at: '2026-12-28T09:00:00',
              },
              jobs: [
                {
                  id: 3,
                  code: 'attendance_alerts',
                  name: 'Pemeriksaan Peringatan Kehadiran',
                  description: 'Memeriksa peserta di bawah batas kehadiran.',
                  schedule_type: 'interval',
                  run_time: null,
                  interval_minutes: 30,
                  is_enabled: true,
                  max_retries: 2,
                  retry_delay_seconds: 60,
                  next_run_at: '2026-12-28T09:30:00',
                },
              ],
            },
          });
        }
        if (method === 'post' && url === '/automation/jobs/3/run') {
          triggeredJobId = 3;
          return ok(202, {
            data: {
              id: 44,
              job_id: 3,
              job_name: 'Pemeriksaan Peringatan Kehadiran',
              trigger: 'manual',
              attempt: 1,
              status: 'queued',
              created_at: '2026-12-28T09:05:00',
              started_at: null,
              finished_at: null,
              duration_ms: null,
              summary: null,
              error: null,
              requested_by: 'Budi Santoso',
            },
          });
        }
        if (method === 'get' && url === '/settings') {
          return ok(200, {
            data: {
              items: [
                {
                  key: 'app.institution',
                  group: 'aplikasi',
                  label: 'Nama institusi',
                  value: 'Universitas Nusantara',
                  type: 'str',
                  options: [],
                },
                {
                  key: 'attendance.threshold',
                  group: 'presensi',
                  label: 'Batas minimum kehadiran (%)',
                  value: '75',
                  type: 'dec',
                  options: [],
                },
              ],
              scales: [
                { letter: 'A', min_score: 85, is_passing: true },
                { letter: 'E', min_score: 0, is_passing: false },
              ],
            },
          });
        }
        if (method === 'put' && url === '/settings/grade-scales') {
          const body = JSON.parse(String(config.data));
          savedScalesCount = body.items.length;
          return ok(200, { data: { recalculated: 12 } });
        }
        if (method === 'get' && url === '/logs') {
          return ok(200, {
            data: [
              {
                id: 99,
                created_at: '2026-12-28T09:06:00',
                actor: 'Budi Santoso',
                category: 'automation',
                action: 'job.run',
                description: 'Menjalankan manual Pemeriksaan Peringatan Kehadiran',
                ip_address: '127.0.0.1',
              },
            ],
            meta: { page: 1, per_page: 30, total: 1, pages: 1 },
          });
        }
        return ok(404, { error: { code: 'not_found', message: '404', fields: {} } });
      },
    );

    expect(await screen.findByText('Worker aktif')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /Jalankan Pemeriksaan Peringatan Kehadiran/i }),
    );
    expect(triggeredJobId).toBe(3);
    expect(await screen.findByText('Permintaan dikirim ke worker.')).toBeInTheDocument();

    // Navigasi ke Pengaturan dari Sidebar
    await user.click(screen.getByRole('link', { name: 'Pengaturan' }));
    expect(router.state.location.pathname).toBe('/pengaturan');
    expect(await screen.findByDisplayValue('Universitas Nusantara')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Simpan kategori' }));
    expect(savedScalesCount).toBe(2);
    expect(
      await screen.findByText('Kategori disimpan. 12 nilai disesuaikan.'),
    ).toBeInTheDocument();

    // Navigasi ke Log Aktivitas dari Sidebar
    await user.click(screen.getByRole('link', { name: 'Log aktivitas' }));
    expect(
      await screen.findAllByText('Menjalankan manual Pemeriksaan Peringatan Kehadiran'),
    ).not.toHaveLength(0);
  });
});
