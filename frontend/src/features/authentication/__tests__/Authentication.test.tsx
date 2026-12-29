import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ToastViewport } from '@/components/ui/Toast';
import { AuthProvider } from '@/features/authentication/AuthContext';
import { appRoutes } from '@/routes/AppRouter';
import { httpClient } from '@/services/apiClient';
import { createAppQueryClient } from '@/services/queryClient';
import { useCsrfStore } from '@/stores/csrfStore';
import { useToastStore } from '@/stores/toastStore';
import type { CurrentUser } from '@/types/domain';

function makeStudent(overrides: Partial<CurrentUser> = {}): CurrentUser {
  return {
    id: 10,
    username: '24010001',
    full_name: 'Citra Lestari',
    email: 'citra@example.com',
    role: 'mahasiswa',
    is_enabled: true,
    must_change_password: false,
    photo: null,
    last_login_at: '2026-12-27T09:00:00',
    permissions: [
      'dashboard.read',
      'alerts.read',
      'courses.read',
      'classes.read',
      'assignments.read',
      'submissions.write',
      'grades.read',
      'attendance.read',
      'notifications.read',
      'profile.manage',
      'photos.read',
    ],
    preferences: { theme: 'terang', motion: 'aktif', sound: true, browser: true },
    identity: {
      name: 'Citra Lestari',
      nim: '24010001',
      entry_year: 2024,
      program: 'Informatika',
      status: 'aktif',
      email: 'citra@example.com',
      semester: 5,
    },
    ...overrides,
  };
}

function createMockServer(initialUser: CurrentUser | null = null) {
  let sessionUser = initialUser;
  let csrfCounter = 0;

  const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
    const method = (config.method || 'get').toLowerCase();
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

    if (method === 'get' && url === '/auth/csrf') {
      csrfCounter += 1;
      return respond(200, { data: { csrf_token: `csrf-token-${csrfCounter}` } });
    }

    if (method === 'get' && url === '/auth/me') {
      if (!sessionUser) {
        return respond(401, {
          error: { code: 'unauthorized', message: 'Sesi Anda sudah berakhir.', fields: {} },
        });
      }
      return respond(200, { data: sessionUser });
    }

    if (method === 'post' && url === '/auth/login') {
      const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
      if (body.username === '24010001' && body.password === 'Benar12345') {
        sessionUser = makeStudent();
        return respond(200, { data: sessionUser });
      }
      if (body.username === 'sementara' && body.password === 'Saas-temp123') {
        sessionUser = makeStudent({
          username: 'sementara',
          must_change_password: true,
        });
        return respond(200, { data: sessionUser });
      }
      return respond(400, {
        error: {
          code: 'bad_request',
          message: 'Nama pengguna atau kata sandi salah.',
          fields: {},
        },
      });
    }

    if (method === 'put' && url === '/auth/password') {
      const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
      if (body.current_password !== 'Saas-temp123') {
        return respond(422, {
          error: {
            code: 'validation_error',
            message: 'Periksa kembali isian.',
            fields: { current_password: 'Kata sandi saat ini salah.' },
          },
        });
      }
      if (sessionUser) {
        sessionUser = { ...sessionUser, must_change_password: false };
      }
      return respond(200, { data: { message: 'Kata sandi diperbarui.' } });
    }

    if (method === 'post' && url === '/auth/logout') {
      sessionUser = null;
      return respond(200, { data: { message: 'Anda sudah keluar.' } });
    }

    if (method === 'get' && url === '/dashboard') {
      return respond(200, {
        data: {
          role: 'mahasiswa',
          semester: 'Gasal 2026/2027',
          threshold: 75,
          counts: { classes: 2, courses: 2, open: 1, submitted: 3, assignments: 4 },
          attendance: { average: 90, at_risk: 0, classes: [], trend: [] },
          grades: { total: 1, passed: 1, average: 88, letters: [{ letter: 'A', count: 1 }], classes: [] },
          alerts: { counts: { critical: 0, warning: 0, information: 0 }, latest: [] },
          courses: [],
          assignments: [],
          schedule: [],
        },
      });
    }

    if (method === 'get' && url === '/assignments') {
      return respond(200, {
        data: [],
        meta: { page: 1, per_page: 20, total: 0, pages: 1 },
      });
    }

    return respond(404, { error: { code: 'not_found', message: 'Tidak ditemukan.', fields: {} } });
  };

  return {
    adapter,
    getCsrfCount: () => csrfCounter,
  };
}

function renderWithRouter(initialEntry: string) {
  const queryClient = createAppQueryClient();
  const router = createMemoryRouter(appRoutes, {
    initialEntries: [initialEntry],
    future: { v7_relativeSplatPath: true },
  });

  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} future={{ v7_startTransition: true }} />
        <ToastViewport />
      </AuthProvider>
    </QueryClientProvider>,
  );

  activeQueryClients.push(queryClient);
  return { ...view, router };
}

const activeQueryClients: Array<ReturnType<typeof createAppQueryClient>> = [];

describe('SAAS Phase 5: Login, Session Validation, Forced Password Change & RBAC Guards', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    act(() => {
      useCsrfStore.getState().clearToken();
      useToastStore.getState().clearToasts();
    });
  });

  afterEach(() => {
    cleanup();
    while (activeQueryClients.length > 0) {
      activeQueryClients.pop()?.clear();
    }
    httpClient.defaults.adapter = originalAdapter;
    act(() => {
      useToastStore.getState().clearToasts();
    });
  });

  it('memvalidasi form kosong, menolak sandi salah, lalu berhasil login dan kembali ke halaman tujuan (?next=)', async () => {
    const user = userEvent.setup();
    const server = createMockServer(null);
    httpClient.defaults.adapter = server.adapter;

    const { router } = renderWithRouter('/tugas');

    // Dialihkan ke /login?next=%2Ftugas
    expect(await screen.findByRole('heading', { name: /Masuk ke akun Anda/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.search).toBe('?next=%2Ftugas');

    // Validasi kosong client-side Zod
    await user.click(screen.getByRole('button', { name: /^Masuk$/i }));
    expect(await screen.findByText('Isi nama pengguna.')).toBeInTheDocument();
    expect(screen.getByText('Isi kata sandi.')).toBeInTheDocument();

    // Kredensial salah -> pesan server tampil
    await user.type(screen.getByLabelText(/Nama pengguna/i), '24010001');
    await user.type(screen.getByLabelText(/^Kata sandi$/i), 'Salah999');
    await user.click(screen.getByRole('button', { name: /^Masuk$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nama pengguna atau kata sandi salah.',
    );

    // Kredensial benar -> CSRF dirotasi & diarahkan ke /tugas
    const pwdInput = screen.getByLabelText(/^Kata sandi$/i);
    await user.clear(pwdInput);
    await user.type(pwdInput, 'Benar12345');
    await user.click(screen.getByRole('button', { name: /^Masuk$/i }));

    expect(await screen.findByRole('heading', { name: 'Tugas' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/tugas');
    // CSRF diambil sebelum login DAN disegarkan kembali sesudah session.clear() login
    expect(server.getCsrfCount()).toBeGreaterThanOrEqual(2);
  });

  it('menolak akses halaman terlarang berdasarkan peran (403) dan menyembunyikan menu admin dari mahasiswa', async () => {
    const user = userEvent.setup();
    const server = createMockServer(makeStudent());
    httpClient.defaults.adapter = server.adapter;

    const { router } = renderWithRouter('/pengaturan');

    expect(await screen.findByRole('heading', { name: /Akses ditolak \(403\)/i })).toBeInTheDocument();
    expect(
      screen.getByText('Peran Anda tidak memiliki izin membuka halaman ini.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pengaturan' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pengguna' })).not.toBeInTheDocument();

    // Logout bersih dari menu akun Topbar
    await user.click(screen.getByRole('button', { name: /Menu akun Citra Lestari/i }));
    await user.click(screen.getByRole('menuitem', { name: /Keluar/i }));

    expect(await screen.findByRole('heading', { name: /Masuk ke akun Anda/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('memaksa akun bersandi sementara ke /profil hingga berhasil mengganti kata sandi', async () => {
    const user = userEvent.setup();
    const server = createMockServer(makeStudent({ must_change_password: true }));
    httpClient.defaults.adapter = server.adapter;

    const { router } = renderWithRouter('/');

    expect(
      await screen.findByText(/Ganti kata sandi sementara Anda terlebih dahulu/i),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/profil');

    // Validasi kekuatan kata sandi baru (minimal 10 karakter + huruf & angka)
    await user.type(screen.getByLabelText(/Kata sandi saat ini/i), 'Saas-temp123');
    await user.type(screen.getByLabelText(/^Kata sandi baru/i), 'pendek1');
    await user.type(screen.getByLabelText(/Konfirmasi kata sandi baru/i), 'pendek1');
    await user.click(screen.getByRole('button', { name: /Simpan kata sandi baru/i }));

    expect(
      await screen.findByText('Minimal 10 karakter dan berisi huruf serta angka.'),
    ).toBeInTheDocument();

    // Isi kata sandi kuat yang valid -> berhasil dan membuka akses Dashboard (/)
    const newPwd = screen.getByLabelText(/^Kata sandi baru/i);
    const confirmPwd = screen.getByLabelText(/Konfirmasi kata sandi baru/i);
    await user.clear(newPwd);
    await user.clear(confirmPwd);
    await user.type(newPwd, 'SandiKuat2026');
    await user.type(confirmPwd, 'SandiKuat2026');
    await user.click(screen.getByRole('button', { name: /Simpan kata sandi baru/i }));

    expect(await screen.findByRole('heading', { name: /Halo, Citra/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });
});
