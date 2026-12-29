import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, httpClient, refreshCsrfToken, setUnauthorizedListener } from '@/services/apiClient';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { useCsrfStore } from '@/stores/csrfStore';
import { formatNumber, formatPercent, parseLocaleDecimal, safeNextPath } from '@/utils/format';

function mockAdapter(
  handler: (config: InternalAxiosRequestConfig) => Promise<{
    status: number;
    data: unknown;
    headers?: Record<string, string>;
  }>,
): AxiosAdapter {
  return async (config) => {
    const result = await handler(config);
    if (result.status >= 400) {
      const error = Object.assign(new Error(`HTTP ${result.status}`), {
        isAxiosError: true,
        config,
        response: {
          status: result.status,
          statusText: String(result.status),
          headers: result.headers ?? {},
          config,
          data: result.data,
        },
      });
      throw error;
    }
    return {
      status: result.status,
      statusText: 'OK',
      headers: result.headers ?? {},
      config,
      data: result.data,
    };
  };
}

describe('SAAS Core Infrastructure: API Client, CSRF Rotation & Error Handling', () => {
  const originalAdapter = httpClient.defaults.adapter;

  beforeEach(() => {
    useCsrfStore.getState().clearToken();
    setUnauthorizedListener(null);
  });

  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter;
    setUnauthorizedListener(null);
  });

  it('mengambil token CSRF otomatis sebelum POST dan menyisipkan header X-CSRFToken', async () => {
    const calls: Array<{ url?: string; csrf?: string }> = [];
    httpClient.defaults.adapter = mockAdapter(async (config) => {
      calls.push({ url: config.url, csrf: config.headers.get('X-CSRFToken') as string | undefined });
      if (config.url === '/auth/csrf') {
        return { status: 200, data: { data: { csrf_token: 'csrf-awal-123' } } };
      }
      return { status: 201, data: { data: { id: 10, code: 'INF301' } } };
    });

    const created = await api.post<{ id: number; code: string }>('/courses', {
      code: 'INF301',
      name: 'Pemrograman Web',
      credits: 3,
    });

    expect(created).toEqual({ id: 10, code: 'INF301' });
    expect(calls).toEqual([
      { url: '/auth/csrf', csrf: undefined },
      { url: '/courses', csrf: 'csrf-awal-123' },
    ]);
  });

  it('menyegarkan token CSRF satu kali dan mengulang permintaan bila sesi berotasi (400 csrf_failed)', async () => {
    useCsrfStore.getState().setToken('token-kadaluarsa');
    let postAttempts = 0;

    httpClient.defaults.adapter = mockAdapter(async (config) => {
      if (config.url === '/auth/csrf') {
        return { status: 200, data: { data: { csrf_token: 'token-segar-999' } } };
      }
      postAttempts += 1;
      const sentToken = config.headers.get('X-CSRFToken');
      if (sentToken !== 'token-segar-999') {
        return {
          status: 400,
          data: { error: { code: 'csrf_failed', message: 'Token keamanan tidak berlaku.', fields: {} } },
        };
      }
      return { status: 200, data: { data: { saved: 1 } } };
    });

    const result = await api.put<{ saved: number }>('/preferences', { theme: 'gelap' });
    expect(result).toEqual({ saved: 1 });
    expect(postAttempts).toBe(2);
    expect(useCsrfStore.getState().token).toBe('token-segar-999');
  });

  it('menormalkan error validasi HTTP 422 dan memetakan fields ke form handler', async () => {
    useCsrfStore.getState().setToken('valid-token');
    httpClient.defaults.adapter = mockAdapter(async () => ({
      status: 422,
      data: {
        error: {
          code: 'validation_error',
          message: 'Periksa kembali isian yang ditandai.',
          fields: { nim: 'NIM sudah dipakai data lain.', email: 'Format email tidak valid.' },
        },
      },
    }));

    let caught: unknown;
    try {
      await api.post('/students', { nim: '24010001' });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    const apiErr = caught as ApiError;
    expect(apiErr.status).toBe(422);
    expect(apiErr.isValidation).toBe(true);
    expect(apiErr.fields.nim).toBe('NIM sudah dipakai data lain.');

    const setError = vi.fn();
    const mapped = applyServerErrorsToForm<{ nim: string; email: string }>(apiErr, setError, ['nim', 'email']);
    expect(mapped).toBe(true);
    expect(setError).toHaveBeenCalledTimes(2);
  });

  it('memicu listener unauthorized pada HTTP 401 tetapi tidak memicunya pada gagal login /auth/login', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedListener(onUnauthorized);
    useCsrfStore.getState().setToken('token-login');

    httpClient.defaults.adapter = mockAdapter(async (config) => {
      if (config.url === '/auth/login') {
        return { status: 401, data: { error: { code: 'login_failed', message: 'Sandi salah.', fields: {} } } };
      }
      return { status: 401, data: { error: { code: 'unauthorized', message: 'Sesi berakhir.', fields: {} } } };
    });

    await expect(api.post('/auth/login', { username: 'x', password: 'y' })).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();

    await expect(api.get('/dashboard')).rejects.toMatchObject({ status: 401, isUnauthorized: true });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('mendeduplikasi permintaan refreshCsrfToken yang berjalan bersamaan', async () => {
    let fetchCount = 0;
    httpClient.defaults.adapter = mockAdapter(async () => {
      fetchCount += 1;
      return { status: 200, data: { data: { csrf_token: 'satu-untuk-semua' } } };
    });

    const [a, b, c] = await Promise.all([refreshCsrfToken(), refreshCsrfToken(), refreshCsrfToken()]);
    expect([a, b, c]).toEqual(['satu-untuk-semua', 'satu-untuk-semua', 'satu-untuk-semua']);
    expect(fetchCount).toBe(1);
  });

  it('mendukung format angka id-ID, koma desimal Indonesia, dan proteksi Open Redirect', () => {
    expect(formatPercent(200 / 3)).toBe('66,7%');
    expect(formatNumber(80.5)).toBe('80,5');
    expect(parseLocaleDecimal('87,5')).toBe(87.5);
    expect(parseLocaleDecimal('87.5')).toBe(87.5);
    expect(parseLocaleDecimal('  ')).toBeNull();
    expect(Number.isNaN(parseLocaleDecimal('abc'))).toBe(true);

    expect(safeNextPath('/kelas/5#nilai')).toBe('/kelas/5#nilai');
    expect(safeNextPath('https://jahat.example')).toBe('/');
    expect(safeNextPath('//jahat.example')).toBe('/');
    expect(safeNextPath('/\\jahat.example')).toBe('/');
  });
});
