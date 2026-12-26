/* Panel notifikasi, notifikasi browser, dan suara peringatan.
   Semua ini hanya bekerja selama halaman SAAS terbuka di browser. */
import { api } from './api.js';
import { el, fmt, icon, user } from './dom.js';
import { prefs, savePrefs } from './prefs.js';
import { popover } from './shell.js';
import { badge, button, fail, state, toast } from './ui.js';

const RANK = { information: 0, recovery: 0, warning: 1, critical: 2 };
const store = {
  get: (key) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { localStorage.setItem(key, value); } catch { /* Penyimpanan diblokir. Penanda berlaku untuk halaman ini saja. */ } },
};
// Id notifikasi terakhir yang sudah dikabarkan. Dibaca ulang setiap putaran supaya dua tab tidak berbunyi untuk kabar yang sama.
const LAST = `saas-terakhir-${user.name}`;
let audio, waiting = null, lastId = Number(store.get(LAST)) || 0;

// Browser hanya mengizinkan suara setelah pengguna berinteraksi. Peringatan yang tertahan dibunyikan satu kali saat itu.
async function unlock() {
  if (!prefs.sound) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') await audio.resume();
  if (waiting && audio.state === 'running') { const priority = waiting; waiting = null; beep(priority); }
}
for (const kind of ['pointerdown', 'keydown']) document.addEventListener(kind, unlock, { passive: true });

/* Dua atau tiga nada pendek, total di bawah satu detik. */
export function beep(priority = 'warning') {
  if (!prefs.sound) return false;
  if (audio?.state !== 'running') { waiting = priority; return false; }
  const tones = priority === 'critical' ? [784, 622, 784] : [659, 880];
  tones.forEach((frequency, index) => {
    const oscillator = audio.createOscillator(), gain = audio.createGain(), start = audio.currentTime + index * 0.2;
    oscillator.type = 'triangle';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.25);
  });
  dispatchEvent(new CustomEvent('bunyi', { detail: priority }));
  return true;
}

export const alarm = {
  async setSound(on) {
    await savePrefs({ sound: on });
    if (on) { await unlock(); beep(); } else waiting = null;
  },
  get permission() { return 'Notification' in window ? Notification.permission : 'unsupported'; },
  async setBrowser(on) {
    if (on && alarm.permission === 'default') await Notification.requestPermission();
    await savePrefs({ browser: on });
    return alarm.permission;
  },
};

export function setCount(total) {
  const node = document.getElementById('bell-count');
  node.hidden = !total;
  node.textContent = total > 99 ? '99+' : total;
  document.getElementById('bell').setAttribute('aria-label', total ? `Notifikasi, ${total} belum dibaca` : 'Notifikasi');
}

async function poll() {
  let wait = 30;
  try {
    lastId = Math.max(lastId, Number(store.get(LAST)) || 0);
    const { unread, items, interval, alarm_priority: minimum } = await api.get(`/notifications/poll?after=${lastId}`);
    wait = interval;
    setCount(unread);
    const fresh = items.filter((item) => item.id > (Number(store.get(LAST)) || 0));
    if (items.length) {
      lastId = Math.max(lastId, ...items.map((item) => item.id));
      store.set(LAST, lastId);
      dispatchEvent(new Event('notifikasi'));
    }
    const urgent = fresh.filter((item) => RANK[item.priority] >= RANK[minimum] || item.category === 'tugas');
    if (urgent.length) announce(urgent);
  } catch { /* Dicoba lagi pada putaran berikutnya. */ }
  setTimeout(poll, wait * 1000);
}

function announce(items) {
  const top = items.reduce((a, b) => (RANK[b.priority] > RANK[a.priority] ? b : a));
  toast(items.length > 1 ? `${top.title}, dan ${items.length - 1} lainnya` : top.title, { critical: 'bad', warning: 'warn' }[top.priority] ?? '');
  if (RANK[top.priority] > 0) beep(top.priority);
  if (prefs.browser && document.hidden && alarm.permission === 'granted') {
    const note = new Notification(top.title, { body: top.body, tag: `saas-${top.id}` });
    note.onclick = () => { window.focus(); location.assign(top.link ?? '/notifikasi'); };
  }
}

async function openPanel() {
  const panel = document.getElementById('bell-panel');
  try {
    const { data: items, meta: { counts } } = await api.page('/notifications?per_page=6');
    setCount(counts.unread);
    const readAll = button('Tandai semua dibaca', { kind: 'quiet', slim: true, onclick: async () => { try { await api.post('/notifications/bulk', { action: 'read', all: true }); openPanel(); dispatchEvent(new Event('notifikasi')); } catch (error) { fail(error); } } });
    const sound = el('button', { type: 'button', class: 'icon-button', 'aria-label': prefs.sound ? 'Matikan suara peringatan' : 'Aktifkan suara peringatan', 'aria-pressed': String(prefs.sound),
      onclick: async () => { await alarm.setSound(!prefs.sound).catch(fail); openPanel(); } }, icon(prefs.sound ? 'sound' : 'mute'));
    panel.replaceChildren(el('header', {}, el('h2', {}, 'Notifikasi'), el('div', { class: 'actions' }, counts.unread > 0 && readAll, sound)),
      ...(items.length ? items.map((item) => el('a', { href: item.link ?? '/notifikasi', onclick: () => markRead(item) },
        el('strong', {}, item.title), el('span', { class: 'small muted' }, `${item.source ?? 'Sistem'}, ${fmt.time(item.created_at)} `), ['critical', 'warning'].includes(item.priority) && badge(item.priority), !item.read_at && badge('active', 'Baru')))
        : [state('Belum ada notifikasi')]),
      el('a', { href: '/notifikasi' }, 'Buka semua notifikasi'));
  } catch (error) { panel.replaceChildren(el('p', { class: 'row' }, error.message)); }
}

export function markRead(item) {
  if (item.read_at) return;
  // keepalive menjaga permintaan tetap terkirim saat halaman berpindah.
  fetch(`/api/notifications/${item.id}`, { method: 'PUT', keepalive: true, body: '{"read":true}', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': document.querySelector('meta[name="csrf-token"]').content } });
}

export function startNotifications() {
  popover(document.getElementById('bell'), document.getElementById('bell-panel'), openPanel);
  poll();
}
