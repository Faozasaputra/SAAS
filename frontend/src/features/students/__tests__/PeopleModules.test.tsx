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
import type { CurrentUser, Lecturer, Student, User } from '@/types/domain';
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

describe('SAAS Phase 7 Batch 1: Users, Students, Lecturers & Grade History', () => {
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

    return render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <RouterProvider router={router} future={{ v7_startTransition: true }} />
          <ToastViewport />
        </AuthProvider>
      </QueryClientProvider>,
    );
  }

  it('mengelola pengguna (/pengguna): menampilkan daftar, menambah administrator baru, dan menampilkan SecretDialog kata sandi sementara', async () => {
    const user = userEvent.setup();
    const users: User[] = [
      {
        id: 1,
        username: 'admin',
        full_name: 'Budi Santoso',
        email: 'admin@saas.ac.id',
        role: 'admin',
        is_enabled: true,
        must_change_password: false,
        photo: null,
        last_login_at: '2026-12-27T08:00:00',
      },
    ];

    mountRoute('/pengguna', async (config: InternalAxiosRequestConfig) => {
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
      if (method === 'get' && url === '/users') {
        return ok(200, {
          data: [...users],
          meta: { page: 1, per_page: 20, total: users.length, pages: 1 },
        });
      }
      if (method === 'post' && url === '/users') {
        const body = JSON.parse(String(config.data));
        const created: User = {
          id: 2,
          username: body.username,
          full_name: body.full_name,
          email: body.email,
          role: 'admin',
          is_enabled: true,
          must_change_password: true,
          photo: null,
          last_login_at: null,
        };
        users.push(created);
        return ok(201, { data: { ...created, temporary_password: 'Saas-Temp-9911' } });
      }
      return ok(404, { error: { code: 'not_found', message: '404', fields: {} } });
    });

    expect(await screen.findByRole('heading', { name: 'Pengguna' })).toBeInTheDocument();
    expect(screen.getAllByText('Budi Santoso').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /Tambah administrator/i }));
    await user.type(screen.getByLabelText(/^Nama pengguna/i), 'admin2');
    await user.type(screen.getByLabelText(/^Nama lengkap/i), 'Sari Utami');
    await user.type(screen.getByLabelText(/^Email/i), 'sari@saas.ac.id');
    await user.click(
      screen.getAllByRole('button', { name: /^Tambah administrator$/i })[1]!,
    );

    expect(
      await screen.findByRole('heading', { name: 'Kata sandi sementara' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Saas-Temp-9911')).toBeInTheDocument();
    expect((await screen.findAllByText('Sari Utami')).length).toBeGreaterThanOrEqual(1);
  });

  it('mengelola mahasiswa (/mahasiswa) dengan Import Excel 2 langkah serta membuka detail (/mahasiswa/:id) & modal Riwayat Nilai', async () => {
    const user = userEvent.setup();
    const students: Student[] = [
      {
        id: 10,
        nim: '24010001',
        name: 'Citra Lestari',
        email: 'citra@saas.ac.id',
        phone: '08123456789',
        program: 'Informatika',
        entry_year: 2024,
        status: 'aktif',
        has_account: false,
        photo: null,
      },
    ];

    mountRoute('/mahasiswa', async (config: InternalAxiosRequestConfig) => {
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
      if (url === '/students/programs') return ok(200, { data: ['Informatika', 'Sistem Informasi'] });
      if (method === 'get' && url === '/students') {
        return ok(200, {
          data: [...students],
          meta: { page: 1, per_page: 20, total: students.length, pages: 1 },
        });
      }
      if (method === 'post' && url === '/students/import') {
        return ok(201, {
          data: {
            id: 77,
            filename: 'mhs.xlsx',
            status: 'validated',
            total_rows: 3,
            valid_rows: 2,
            errors: [{ row: 4, fields: { nim: 'NIM sudah terdaftar.' } }],
            preview: [],
          },
        });
      }
      if (method === 'post' && url === '/students/import/77/commit') {
        return ok(200, { data: { saved: 2 } });
      }
      if (method === 'get' && url === '/students/10') {
        return ok(200, {
          data: {
            ...students[0],
            classes: [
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
                scores: { '1': 88 },
                assessed: 100,
                missing: [],
                final_score: 88,
                letter: 'A',
                is_passed: true,
                percent: 90,
                risk: null,
                zone: 'aman',
                held: 10,
                present: 9,
              },
            ],
          },
        });
      }
      if (method === 'get' && url === '/grades/enrollments/501/history') {
        return ok(200, {
          data: [
            {
              item: 'UTS',
              old: null,
              new: 88,
              source: 'manual',
              by: 'Dr. Rina Wijaya',
              at: '2026-12-27T07:00:00',
            },
          ],
        });
      }
      return ok(404, { error: { code: 'not_found', message: '404', fields: {} } });
    });

    expect(await screen.findByRole('heading', { name: 'Mahasiswa' })).toBeInTheDocument();
    expect((await screen.findAllByText('Citra Lestari')).length).toBeGreaterThanOrEqual(1);

    // Uji alur Import Excel 2 langkah
    await user.click(screen.getByRole('button', { name: /Import Excel/i }));
    const fileInput = screen.getByLabelText(/Berkas Excel/i);
    const fakeXlsx = new File(['dummy'], 'mhs.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    await user.upload(fileInput, fakeXlsx);
    await user.click(screen.getByRole('button', { name: /Periksa berkas/i }));

    expect(await screen.findByText(/2 dari 3 baris siap disimpan/i)).toBeInTheDocument();
    expect(screen.getByText(/NIM sudah terdaftar/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Simpan 2 mahasiswa/i }));
    expect(await screen.findByText('2 mahasiswa disimpan.')).toBeInTheDocument();

    // Navigasi ke halaman Detail Mahasiswa & buka Riwayat Nilai
    await user.click(screen.getAllByRole('link', { name: 'Citra Lestari' })[0]!);
    expect(await screen.findByRole('heading', { name: 'Detail mahasiswa' })).toBeInTheDocument();
    expect((await screen.findAllByText('IF201 Basis Data - A')).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getAllByRole('button', { name: /Riwayat nilai IF201 Basis Data - A/i })[0]!);
    expect(await screen.findByText(/Dr\. Rina Wijaya, lewat diketik/i)).toBeInTheDocument();
    expect(screen.getByText('UTS')).toBeInTheDocument();
  });

  it('mengelola dosen (/dosen) & pembuatan akun login dosen serta menampilkan detail dosen (/dosen/:id)', async () => {
    const user = userEvent.setup();
    const lecturers: Lecturer[] = [
      {
        id: 5,
        nidn: '0412058801',
        name: 'Dr. Rina Wijaya',
        email: 'rina@saas.ac.id',
        phone: '0811223344',
        program: 'Informatika',
        status: 'aktif',
        has_account: false,
        photo: null,
      },
    ];

    mountRoute('/dosen', async (config: InternalAxiosRequestConfig) => {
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
      if (method === 'get' && url === '/lecturers') {
        return ok(200, {
          data: [...lecturers],
          meta: { page: 1, per_page: 20, total: lecturers.length, pages: 1 },
        });
      }
      if (method === 'post' && url === '/lecturers/5/account') {
        lecturers[0] = { ...lecturers[0]!, has_account: true };
        return ok(201, {
          data: { username: '0412058801', temporary_password: 'Saas-Dosen-7721' },
        });
      }
      if (method === 'get' && url === '/lecturers/5') {
        return ok(200, {
          data: {
            ...lecturers[0],
            classes: [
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
                members: 32,
              },
            ],
          },
        });
      }
      return ok(404, { error: { code: 'not_found', message: '404', fields: {} } });
    });

    expect(await screen.findByRole('heading', { name: 'Dosen' })).toBeInTheDocument();
    const createAccountBtns = await screen.findAllByRole('button', {
      name: /Buat akun Dr\. Rina Wijaya/i,
    });
    await user.click(createAccountBtns[0]!);
    expect(await screen.findByText('Saas-Dosen-7721')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Selesai' }));

    await user.click(screen.getAllByRole('link', { name: 'Dr. Rina Wijaya' })[0]!);
    expect(await screen.findByText('Kelas yang diampu')).toBeInTheDocument();
    expect(screen.getByText('32 peserta')).toBeInTheDocument();
  });
});
