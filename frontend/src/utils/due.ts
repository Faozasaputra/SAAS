import type { BadgeVariant } from '@/components/ui/Badge';

export interface DueCountdownInfo {
  variant: BadgeVariant;
  label: string;
}

/**
 * Menghitung label sisa waktu tenggat tugas dalam Bahasa Indonesia yang mudah dipahami,
 * selaras dengan fungsi due() di dashboards/student.js.
 */
export function describeDueCountdown(dueAtIso: string, nowMs = Date.now()): DueCountdownInfo {
  const targetMs = new Date(dueAtIso).getTime();
  if (Number.isNaN(targetMs)) {
    return { variant: 'neutral', label: '-' };
  }
  const hours = (targetMs - nowMs) / 3_600_000;
  if (hours < 0) {
    return { variant: 'danger', label: 'Terlambat' };
  }
  if (hours < 24) {
    return {
      variant: 'warning',
      label: hours < 1 ? 'Kurang dari 1 jam' : `${Math.floor(hours)} jam lagi`,
    };
  }
  return {
    variant: 'info',
    label: `${Math.floor(hours / 24)} hari lagi`,
  };
}

const ACADEMIC_PREFIXES = new Set(['dr.', 'prof.', 'ir.', 'h.', 'hj.', 'drg.', 'drh.']);

export function firstNameGreeting(fullName: string | undefined | null): string {
  const parts = fullName?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (parts.length === 0) return 'Halo';
  const [first, second] = parts;
  if (second && ACADEMIC_PREFIXES.has(first.toLowerCase())) {
    return `Halo, ${first} ${second}`;
  }
  return `Halo, ${first}`;
}
