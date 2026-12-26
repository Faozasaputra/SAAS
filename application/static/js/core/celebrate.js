// Umpan balik visual saat aktivitas selesai. Hanya untuk mahasiswa dengan animasi aktif, sekali putar, tanpa mengganggu klik.
import { isStudent } from './dom.js';
import { color, motion } from './prefs.js';

export function celebrate(origin) {
  if (!isStudent || motion() !== 'aktif') return;
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), box = origin.getBoundingClientRect();
  canvas.className = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  document.body.append(canvas);
  const tones = [color('--accent-mark'), color('--amber-mark'), '#c8dc62', color('--accent-strong')];
  const bits = Array.from({ length: 54 }, (_, index) => ({ x: box.left + box.width / 2, y: box.top, vx: (Math.random() - 0.5) * 520, vy: -260 - Math.random() * 340, size: 5 + Math.random() * 5, turn: Math.random() * 6, tone: tones[index % 4] }));
  const started = performance.now();
  let last = started;
  const step = (time) => {
    const delta = Math.min((time - last) / 1000, 0.05), age = (time - started) / 1300;
    last = time;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.globalAlpha = Math.max(0, 1 - age ** 3);
    for (const bit of bits) {
      bit.vy += 900 * delta; bit.x += bit.vx * delta; bit.y += bit.vy * delta; bit.turn += delta * 7;
      pen.save();
      pen.translate(bit.x, bit.y);
      pen.rotate(bit.turn);
      pen.fillStyle = bit.tone;
      pen.fillRect(-bit.size / 2, -bit.size / 4, bit.size, bit.size / 2);
      pen.restore();
    }
    if (age < 1) requestAnimationFrame(step); else canvas.remove();
  };
  requestAnimationFrame(step);
}
