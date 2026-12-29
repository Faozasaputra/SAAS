function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export const appEnv = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, ''),
  apiTimeoutMs: parsePositiveInt(import.meta.env.VITE_API_TIMEOUT_MS, 30_000),
  apiUploadTimeoutMs: parsePositiveInt(import.meta.env.VITE_API_UPLOAD_TIMEOUT_MS, 60_000),
  appName: import.meta.env.VITE_APP_NAME || 'Smart Academic Automation System',
  isDev: import.meta.env.DEV,
  isProd: import.meta.env.PROD,
} as const;
