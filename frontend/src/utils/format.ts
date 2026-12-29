const numberFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const singleDecimalFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

/**
 * Pemformat angka, persentase, dan waktu sesuai aturan bisnis SAAS (WIB / id-ID).
 * Catatan: Server mengirim persentase kehadiran tanpa pembulatan; pembulatan satu desimal
 * hanya terjadi di fungsi formatPercent() untuk tampilan teks.
 */
export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-';
  return numberFormatter.format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-';
  return `${singleDecimalFormatter.format(value)}%`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatWeekdayDate(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Menormalkan input angka desimal berformat Indonesia ("80,5") atau internasional ("80.5").
 * Mengembalikan null bila string kosong, atau NaN bila bukan angka valid.
 */
export function parseLocaleDecimal(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(',', '.');
  if (!/^[+-]?\d+(\.\d+)?$/.test(normalized)) return Number.NaN;
  return Number(normalized);
}

/**
 * Memvalidasi parameter redirect (?next=...) agar bebas dari serangan Open Redirect,
 * mereplikasi aturan _safe_next() di application/routes/pages.py.
 */
export function safeNextPath(target: string | null | undefined, fallback = '/'): string {
  if (!target) return fallback;
  if (!target.startsWith('/') || target.startsWith('//') || target.includes('\\')) {
    return fallback;
  }
  try {
    const parsed = new URL(target, 'http://saas.local');
    if (parsed.origin !== 'http://saas.local') return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
