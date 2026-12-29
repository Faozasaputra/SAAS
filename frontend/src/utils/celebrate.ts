import { usePreferencesStore } from '@/stores/preferencesStore';
import type { UserRole } from '@/types/rbac';

/**
 * Efek konfeti ringan satu kali putar saat mahasiswa berhasil mengumpulkan tugas,
 * mereplikasi perilaku core/celebrate.js tanpa mengganggu interaksi klik (pointer-events-none).
 */
export function triggerStudentCelebration(
  originElement: HTMLElement | null,
  role: UserRole | null,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const motion = usePreferencesStore.getState().motion;
  if (role !== 'mahasiswa' || motion !== 'aktif') return;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const box = originElement?.getBoundingClientRect() ?? {
    left: window.innerWidth / 2 - 40,
    top: window.innerHeight / 2,
    width: 80,
  };

  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'pointer-events-none fixed inset-0 z-[120]';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);

  const tones = ['#059669', '#f59e0b', '#84cc16', '#10b981'];
  const particles = Array.from({ length: 54 }, (_, idx) => ({
    x: box.left + box.width / 2,
    y: box.top,
    vx: (Math.random() - 0.5) * 520,
    vy: -260 - Math.random() * 340,
    size: 5 + Math.random() * 5,
    turn: Math.random() * 6,
    tone: tones[idx % tones.length]!,
  }));

  const started = performance.now();
  let last = started;

  const step = (time: number) => {
    const delta = Math.min((time - last) / 1000, 0.05);
    const age = (time - started) / 1300;
    last = time;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = Math.max(0, 1 - age ** 3);

    for (const bit of particles) {
      bit.vy += 900 * delta;
      bit.x += bit.vx * delta;
      bit.y += bit.vy * delta;
      bit.turn += delta * 7;
      ctx.save();
      ctx.translate(bit.x, bit.y);
      ctx.rotate(bit.turn);
      ctx.fillStyle = bit.tone;
      ctx.fillRect(-bit.size / 2, -bit.size / 4, bit.size, bit.size / 2);
      ctx.restore();
    }

    if (age < 1) {
      window.requestAnimationFrame(step);
    } else {
      canvas.remove();
    }
  };

  window.requestAnimationFrame(step);
}
