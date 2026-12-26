// Satu pintu untuk semua panggilan REST API.
const token = document.querySelector('meta[name="csrf-token"]').content;

export class ApiError extends Error {
  constructor(status, { message, code, fields }) {
    super(message);
    Object.assign(this, { status, code, fields: fields ?? {} });
  }
}

async function request(method, path, body) {
  const headers = { Accept: 'application/json', 'X-CSRFToken': token };
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(`/api${path}`, { method, headers, body: isForm ? body : body && JSON.stringify(body) });
  } catch {
    throw new ApiError(0, { message: 'Server tidak bisa dihubungi. Periksa koneksi Anda lalu coba lagi.' });
  }
  if (response.status === 401) {
    location.assign(`/login?next=${encodeURIComponent(location.pathname)}`);
    return new Promise(() => {});
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, payload?.error ?? { message: 'Server memberi jawaban yang tidak dikenal.' });
  return payload;
}

export const query = (values) => {
  const entries = Object.entries(values).filter(([, value]) => value !== '' && value !== null && value !== undefined);
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
};

export const api = {
  page: (path) => request('GET', path),
  get: async (path) => (await request('GET', path)).data,
  post: async (path, body = {}) => (await request('POST', path, body)).data,
  put: async (path, body) => (await request('PUT', path, body)).data,
  remove: async (path) => (await request('DELETE', path)).data,
};

export async function download(path) {
  const response = await fetch(`/api${path}`, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(response.status, payload?.error ?? { message: 'Berkas tidak bisa diunduh.' });
  }
  const name = /filename="?([^";]+)/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'berkas';
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await response.blob());
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  return name;
}
