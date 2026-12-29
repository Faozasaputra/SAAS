import axios from 'axios';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import type { ApiErrorBody, ApiErrorEnvelope } from '@/types/api';

const DEFAULT_STATUS_MESSAGES: Record<number, string> = {
  400: 'Permintaan tidak dapat diproses. Periksa kembali isian Anda.',
  401: 'Sesi Anda sudah berakhir. Silakan masuk kembali.',
  403: 'Peran Anda tidak memiliki izin untuk tindakan ini.',
  404: 'Data atau halaman tidak ditemukan.',
  409: 'Data bentrok atau sedang digunakan oleh data lain.',
  413: 'Ukuran berkas melebihi batas maksimal 10 MB.',
  422: 'Periksa kembali isian yang ditandai.',
  429: 'Terlalu banyak permintaan dalam waktu singkat. Coba beberapa saat lagi.',
  500: 'Terjadi kesalahan di server. Detailnya telah tercatat di log sistem.',
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;

  constructor(status: number, body?: Partial<ApiErrorBody>) {
    const fallbackMessage =
      status === 0
        ? 'Server tidak bisa dihubungi. Periksa koneksi Anda lalu coba lagi.'
        : DEFAULT_STATUS_MESSAGES[status] ?? 'Permintaan tidak bisa diproses.';
    super(body?.message || fallbackMessage);
    this.name = 'ApiError';
    this.status = status;
    this.code = body?.code || (status === 0 ? 'network_error' : `http_${status}`);
    this.fields = body?.fields ?? {};
  }

  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isConflict(): boolean {
    return this.status === 409;
  }

  get isValidation(): boolean {
    return this.status === 422 || Object.keys(this.fields).length > 0;
  }

  get isCsrfFailure(): boolean {
    return this.status === 400 && this.code === 'csrf_failed';
  }

  get isNetworkOrTimeout(): boolean {
    return this.status === 0;
  }

  get firstFieldMessage(): string | undefined {
    return Object.values(this.fields)[0];
  }
}

function extractEnvelope(data: unknown): Partial<ApiErrorBody> | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const maybe = data as Partial<ApiErrorEnvelope>;
  if (maybe.error && typeof maybe.error === 'object') {
    return maybe.error;
  }
  return undefined;
}

export async function normalizeApiError(error: unknown): Promise<ApiError> {
  if (error instanceof ApiError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout')) {
      return new ApiError(0, {
        code: 'timeout',
        message: 'Waktu permintaan habis. Server sedang sibuk atau koneksi lambat.',
      });
    }

    if (!error.response) {
      return new ApiError(0, {
        code: 'network_error',
        message: 'Server tidak bisa dihubungi. Periksa koneksi Anda lalu coba lagi.',
      });
    }

    const { status, data } = error.response;

    if (typeof Blob !== 'undefined' && data instanceof Blob) {
      try {
        const text = await data.text();
        const parsed = JSON.parse(text) as unknown;
        return new ApiError(status, extractEnvelope(parsed));
      } catch {
        return new ApiError(status);
      }
    }

    return new ApiError(status, extractEnvelope(data));
  }

  if (error instanceof Error) {
    return new ApiError(0, { code: 'client_error', message: error.message });
  }

  return new ApiError(0, { code: 'unknown_error', message: 'Terjadi kesalahan yang tidak dikenal.' });
}

/**
 * Memetakan error.fields dari server Flask langsung ke field React Hook Form.
 * Mengembalikan true bila minimal satu field berhasil ditandai.
 */
export function applyServerErrorsToForm<TFieldValues extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<TFieldValues>,
  knownFields?: ReadonlyArray<Path<TFieldValues>>,
): boolean {
  if (!(error instanceof ApiError)) return false;
  const entries = Object.entries(error.fields);
  if (entries.length === 0) return false;

  let applied = false;
  for (const [key, message] of entries) {
    if (!knownFields || knownFields.includes(key as Path<TFieldValues>)) {
      setError(key as Path<TFieldValues>, { type: 'server', message });
      applied = true;
    }
  }
  return applied;
}
