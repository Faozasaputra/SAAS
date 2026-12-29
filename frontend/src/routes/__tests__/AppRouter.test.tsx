import { render, screen } from '@testing-library/react';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { createPermissionChecker } from '@/hooks/usePermission';
import { buildMenuGroups } from '@/routes/menuConfig';
import { httpClient } from '@/services/apiClient';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { CurrentUser } from '@/types/domain';

function unauthAdapter(): AxiosAdapter {
  return async (config: InternalAxiosRequestConfig) => {
    const error = Object.assign(new Error('HTTP 401'), {
      isAxiosError: true,
      config,
      response: {
        status: 401,
        statusText: '401',
        headers: {},
        config,
        data: { error: { code: 'unauthorized', message: 'Sesi berakhir.', fields: {} } },
      },
    });
    throw error;
  };
}

describe('SAAS App Shell Foundation, RBAC Menu & Preferences Store', () => {
  const originalAdapter = httpClient.defaults.adapter;

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
  });

  it('mengalihkan pengunjung belum login ke halaman Masuk (/login) secara otomatis', async () => {
    httpClient.defaults.adapter = unauthAdapter();
    window.history.pushState({}, '', '/');

    render(<App />);
    expect(await screen.findByRole('heading', { name: /Masuk ke akun Anda/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nama pengguna/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Kata sandi$/i)).toBeInTheDocument();
  });

  it('menyinkronkan tema terang dan gelap ke atribut DOM html', () => {
    usePreferencesStore.getState().setLocalPreferences({ theme: 'gelap', motion: 'minimal' });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('gelap');
    expect(document.documentElement.dataset.motion).toBe('minimal');

    usePreferencesStore.getState().setLocalPreferences({ theme: 'terang', motion: 'aktif' });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.dataset.theme).toBe('terang');
  });

  it('menyaring grup navigasi secara akurat sesuai izin peran RBAC', () => {
    const studentUser: CurrentUser = {
      id: 3,
      username: '24010001',
      full_name: 'Mahasiswa Contoh',
      email: 'mhs1@example.com',
      role: 'mahasiswa',
      is_enabled: true,
      must_change_password: false,
      photo: null,
      last_login_at: null,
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
      preferences: { theme: 'sistem', motion: 'aktif', sound: true, browser: true },
      identity: {
        name: 'Mahasiswa Contoh',
        nim: '24010001',
        entry_year: 2024,
        program: 'Informatika',
        status: 'aktif',
        email: 'mhs1@example.com',
        semester: 5,
      },
    };

    const checker = createPermissionChecker(studentUser);
    expect(checker.isStudent).toBe(true);
    expect(checker.can('submissions.write')).toBe(true);
    expect(checker.can('settings.manage')).toBe(false);

    const groups = buildMenuGroups(checker.permissions);
    expect(groups.Sistem).toBeUndefined();
    expect(groups.Ringkasan?.map((item) => item.url)).toEqual(['/', '/alert']);
    expect(groups.Akademik?.map((item) => item.url)).toEqual([
      '/mata-kuliah',
      '/kelas',
      '/tugas',
      '/nilai',
      '/presensi',
    ]);
  });
});
