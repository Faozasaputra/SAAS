// Preferensi tampilan: tema, animasi, dan suara. Disimpan di database dan berlaku di semua perangkat pengguna.
import { api } from './api.js';
import { icon, user } from './dom.js';

const root = document.documentElement;
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const systemStill = matchMedia('(prefers-reduced-motion: reduce)');
export const prefs = { theme: 'sistem', motion: 'aktif', sound: true, browser: true, ...user.prefs };

export const isDark = () => (root.dataset.theme === 'sistem' ? systemDark.matches : root.dataset.theme === 'gelap');
/* Reduce Motion di sistem operasi selalu menang atas pilihan di aplikasi. */
export const motion = () => (systemStill.matches ? 'nonaktif' : root.dataset.motion);

function apply() {
  root.dataset.theme = prefs.theme;
  root.dataset.motion = prefs.motion;
  try { localStorage.setItem('saas-tema', prefs.theme); } catch { /* Halaman login memakai tema sistem. */ }
  paintToggle();
  dispatchEvent(new Event('tampilan'));
}

export async function savePrefs(changes) {
  Object.assign(prefs, changes);
  apply();
  if (user.role) await api.put('/preferences', changes);
}

function paintToggle() {
  const toggle = document.getElementById('theme');
  if (!toggle) return;
  toggle.replaceChildren(icon(isDark() ? 'sun' : 'moon'));
  toggle.setAttribute('aria-label', isDark() ? 'Pakai mode terang' : 'Pakai mode gelap');
}

export function startPrefs() {
  if (user.role) apply(); else { prefs.theme = root.dataset.theme; paintToggle(); }
  document.getElementById('theme')?.addEventListener('click', () => savePrefs({ theme: isDark() ? 'terang' : 'gelap' }).catch(() => { /* Tema tetap berlaku di halaman ini. */ }));
  for (const query of [systemDark, systemStill]) query.addEventListener('change', () => { paintToggle(); dispatchEvent(new Event('tampilan')); });
}

const probe = document.createElement('span');
probe.hidden = true;
/* Nilai akhir sebuah token warna, dipakai grafik karena canvas tidak mengenal light-dark(). */
export function color(token) {
  if (!probe.isConnected) document.body.append(probe);
  probe.style.color = `var(${token})`;
  return getComputedStyle(probe).color;
}
