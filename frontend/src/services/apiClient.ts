import axios, { type AxiosInstance, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import { useCsrfStore } from '@/stores/csrfStore';
import type { ApiEnvelope, PageMeta, PaginatedEnvelope } from '@/types/api';
import { appEnv } from '@/utils/env';
import { normalizeApiError } from './errorHandler';

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _csrfRetried?: boolean;
  _skipUnauthorizedHandler?: boolean;
}

type UnauthorizedListener = () => void;
let unauthorizedListener: UnauthorizedListener | null = null;

export function setUnauthorizedListener(listener: UnauthorizedListener | null): void {
  unauthorizedListener = listener;
}

export const httpClient: AxiosInstance = axios.create({
  baseURL: appEnv.apiBaseUrl,
  timeout: appEnv.apiTimeoutMs,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
  },
});

let inflightCsrfPromise: Promise<string> | null = null;

export async function refreshCsrfToken(): Promise<string> {
  if (!inflightCsrfPromise) {
    inflightCsrfPromise = httpClient
      .get<ApiEnvelope<{ csrf_token: string }>>('/auth/csrf', {
        headers: { 'Cache-Control': 'no-cache' },
      })
      .then((response) => {
        const token = response.data.data.csrf_token;
        useCsrfStore.getState().setToken(token);
        return token;
      })
      .finally(() => {
        inflightCsrfPromise = null;
      });
  }
  return inflightCsrfPromise;
}

export async function ensureCsrfToken(): Promise<string> {
  const existing = useCsrfStore.getState().token;
  if (existing) return existing;
  return refreshCsrfToken();
}

httpClient.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const method = (config.method || 'get').toLowerCase();
  if (MUTATING_METHODS.has(method) && config.url !== '/auth/csrf') {
    const token = await ensureCsrfToken();
    config.headers.set('X-CSRFToken', token);
  }
  return config;
});

httpClient.interceptors.response.use(
  (response) => response,
  async (rawError: unknown) => {
    const apiError = await normalizeApiError(rawError);

    if (axios.isAxiosError(rawError) && rawError.config) {
      const originalConfig = rawError.config as RetryableRequestConfig;

      if (apiError.isCsrfFailure && !originalConfig._csrfRetried && originalConfig.url !== '/auth/csrf') {
        originalConfig._csrfRetried = true;
        useCsrfStore.getState().clearToken();
        const freshToken = await refreshCsrfToken();
        originalConfig.headers.set('X-CSRFToken', freshToken);
        return httpClient.request(originalConfig);
      }

      if (
        apiError.isUnauthorized &&
        !originalConfig._skipUnauthorizedHandler &&
        originalConfig.url !== '/auth/login'
      ) {
        unauthorizedListener?.();
      }
    }

    throw apiError;
  },
);

export function cleanParams<T extends object>(params?: T): Record<string, unknown> | undefined {
  if (!params) return undefined;
  const entries = Object.entries(params).filter(
    ([, value]) => value !== '' && value !== null && value !== undefined,
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export const api = {
  async get<T>(url: string, params?: object, config?: AxiosRequestConfig): Promise<T> {
    const response = await httpClient.get<ApiEnvelope<T>>(url, {
      ...config,
      params: cleanParams(params),
    });
    return response.data.data;
  },

  async getPaginated<T, M extends object = PageMeta>(
    url: string,
    params?: object,
    config?: AxiosRequestConfig,
  ): Promise<PaginatedEnvelope<T, M>> {
    const response = await httpClient.get<PaginatedEnvelope<T, M>>(url, {
      ...config,
      params: cleanParams(params),
    });
    return response.data;
  },

  async post<T>(url: string, body: unknown = {}, config?: AxiosRequestConfig): Promise<T> {
    const isMultipart = typeof FormData !== 'undefined' && body instanceof FormData;
    const response = await httpClient.post<ApiEnvelope<T>>(url, body, {
      timeout: isMultipart ? appEnv.apiUploadTimeoutMs : appEnv.apiTimeoutMs,
      ...config,
    });
    return response.data.data;
  },

  async put<T>(url: string, body: unknown = {}, config?: AxiosRequestConfig): Promise<T> {
    const isMultipart = typeof FormData !== 'undefined' && body instanceof FormData;
    const response = await httpClient.put<ApiEnvelope<T>>(url, body, {
      timeout: isMultipart ? appEnv.apiUploadTimeoutMs : appEnv.apiTimeoutMs,
      ...config,
    });
    return response.data.data;
  },

  async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response = await httpClient.delete<ApiEnvelope<T>>(url, config);
    return response.data.data;
  },
};

export async function downloadApiFile(
  url: string,
  params?: object,
  fallbackFilename = 'berkas',
): Promise<string> {
  const response = await httpClient.get<Blob>(url, {
    params: cleanParams(params),
    responseType: 'blob',
    timeout: appEnv.apiUploadTimeoutMs,
  });

  const disposition = String(response.headers['content-disposition'] ?? '');
  const matchedName = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(disposition)?.[1];
  const filename = matchedName ? decodeURIComponent(matchedName.trim()) : fallbackFilename;

  const objectUrl = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
  return filename;
}
