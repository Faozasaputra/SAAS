import { download } from './api.js';
import { el, fmt, icon } from './dom.js';

export function toast(message, kind = '') {
  const node = el('div', { class: `toast ${kind}` }, message);
  document.getElementById('toasts').append(node);
  setTimeout(() => node.remove(), kind === 'bad' ? 8000 : 4500);
}

export const fail = (error) => {
  if (!error.status && error.name !== 'ApiError' && !('fields' in error)) console.error(error);
  const detail = Object.values(error.fields ?? {})[0];
  toast(detail ? `${error.message} ${detail}` : error.message, 'bad');
};

// Jalankan aksi tombol: kunci tombol selama proses, tampilkan hasil atau kesalahan.
export async function act(button, run, success) {
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try {
    const result = await run();
    if (success) toast(typeof success === 'function' ? success(result) : success);
    return result;
  } catch (error) {
    fail(error);
    return undefined;
  } finally {
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

export function button(label, { kind = '', iconName, onclick, slim, ...rest } = {}) {
  return el('button', { type: 'button', class: `btn ${kind} ${slim ? 'slim' : ''}`, onclick, ...rest }, iconName && icon(iconName), label);
}

export function modal(title, content, { wide = false } = {}) {
  const heading = el('h2', { id: `modal-${Date.now()}` }, title);
  const dialog = el('dialog', { class: wide ? 'wide' : '', 'aria-labelledby': heading.id },
    el('header', {}, heading, el('button', { class: 'icon-button', type: 'button', 'aria-label': 'Tutup', onclick: () => dialog.close() }, icon('close'))),
    el('div', { class: 'body' }, content));
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export function confirmAction(title, message, label, run, kind = 'danger') {
  const go = button(label, { kind, onclick: async () => {
    const done = await act(go, async () => { await run(); return true; });
    if (done) dialog.close();
  } });
  const dialog = modal(title, [el('p', {}, message), el('footer', {}, button('Batal', { onclick: () => dialog.close() }), go)]);
}

const BADGES = {
  incomplete: ['', 'Belum lengkap'], passed: ['good', 'Lulus'], notpassed: ['bad', 'Gagal'],
  draf: ['', 'Draf'], ditutup: ['', 'Ditutup'], hadir: ['good', 'Hadir'], izin: ['warn', 'Izin'], sakit: ['warn', 'Sakit'], alpa: ['bad', 'Alpa'],
  committed: ['good', 'Diproses'], rejected: ['bad', 'Ditolak'],
  aktif: ['good', 'Aktif'], nonaktif: ['', 'Nonaktif'], cuti: ['warn', 'Cuti'], lulus: ['info', 'Lulus'],
  critical: ['bad', 'Critical'], warning: ['warn', 'Warning'], information: ['info', 'Information'], recovery: ['good', 'Recovery'],
  active: ['bad', 'Active'], acknowledged: ['warn', 'Acknowledged'], resolved: ['good', 'Resolved'],
  pending: ['info', 'Pending'], sent: ['good', 'Sent'], failed: ['bad', 'Failed'], retrying: ['warn', 'Retrying'],
  queued: ['info', 'Menunggu worker'], running: ['info', 'Berjalan'], success: ['good', 'Berhasil'],
  terjadwal: ['info', 'Terjadwal'], berlangsung: ['good', 'Sudah berlangsung'], batal: ['', 'Batal'],
};
export function badge(value, label) {
  const [kind, text] = BADGES[value] ?? ['', value];
  return el('span', { class: `badge ${kind}` }, label ?? (value === 'failed' && label === undefined ? 'Failed' : text));
}

export function state(title, message, action) {
  const art = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  art.setAttribute('class', 'art');
  art.setAttribute('viewBox', '0 0 92 72');
  art.setAttribute('aria-hidden', 'true');
  for (const [d, part] of [['M46 34 88 52 46 70 4 52z', 'a'], ['M46 18 88 36 46 54 4 36z', 'b'], ['M46 2 88 20 46 38 4 20z', 'c']]) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d); path.setAttribute('class', part);
    art.append(path);
  }
  return el('div', { class: 'state' }, art, el('h3', {}, title), message && el('p', {}, message), action);
}

export const errorState = (error, retry) => state('Data tidak bisa dimuat', error.message, retry && button('Coba lagi', { onclick: retry }));
export const loading = (lines = 5) => el('div', { class: 'card pad stack', 'aria-busy': 'true', 'aria-label': 'Memuat data' }, Array.from({ length: lines }, () => el('div', { class: 'skeleton' })));

export function pageHead(title, description, ...actions) {
  document.title = `${title} | ${document.title.split(' | ').pop()}`;
  return el('div', { class: 'page-head' }, el('div', {}, el('h1', {}, title), description && el('p', {}, description)), actions.length > 0 && el('div', { class: 'actions' }, actions));
}

export const facts = (items) => el('dl', { class: 'facts' }, items.map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', {}, value ?? '-'))));

export const ZONES = { aman: 'Memenuhi batas', mendekati: 'Mendekati batas', kurang: 'Di bawah batas' };

// Indikator kehadiran yang sama di semua halaman. Warna selalu disertai teks untuk pembaca layar.
export function presence({ percent, zone }) {
  if (percent === null || percent === undefined) return el('span', { class: 'muted' }, 'Belum ada');
  return el('span', { class: 'meter num', title: ZONES[zone] }, el('span', { class: 'bar', 'data-zone': zone, 'aria-hidden': 'true' }, el('i', { 'width%': percent })),
    el('span', { class: 'zone', 'data-zone': zone }, fmt.percent(percent), el('span', { class: 'sr-only' }, `, ${ZONES[zone]}`)));
}

export const passBadge = (row) => (row.is_passed === null ? badge('incomplete') : badge(row.is_passed ? 'passed' : 'notpassed'));

export function exportButtons(path, done) {
  return ['pdf', 'xlsx'].map((format) => button(`Export ${format === 'pdf' ? 'PDF' : 'Excel'}`, { slim: true, iconName: 'download', onclick: (event) => act(event.currentTarget, () => download(path(format)), done) }));
}

export function tabs(items) {
  const panel = el('div', { role: 'tabpanel' });
  const bar = el('div', { class: 'tabs', role: 'tablist' });
  const open = (key) => {
    const item = items.find((entry) => entry.key === key) ?? items[0];
    for (const node of bar.children) node.setAttribute('aria-selected', String(node.dataset.key === item.key));
    history.replaceState(null, '', `#${item.key}`);
    panel.replaceChildren(loading());
    Promise.resolve(item.render()).then((node) => panel.replaceChildren(node)).catch((error) => panel.replaceChildren(errorState(error, () => open(key))));
  };
  bar.append(...items.map((item) => el('button', { type: 'button', role: 'tab', dataset: { key: item.key }, onclick: () => open(item.key) }, item.label, item.tally !== undefined && el('span', { class: 'tally num' }, item.tally))));
  addEventListener('hashchange', () => { if (bar.isConnected) open(location.hash.slice(1)); });
  open(location.hash.slice(1));
  return el('div', {}, bar, panel);
}

export function secretDialog(username, password) {
  modal('Kata sandi sementara', [
    el('p', {}, 'Salin sekarang. Kata sandi ini hanya tampil satu kali dan wajib diganti saat login pertama.'),
    el('div', {}, el('p', { class: 'muted small' }, 'Nama pengguna'), el('p', { class: 'secret' }, username)),
    el('div', {}, el('p', { class: 'muted small' }, 'Kata sandi sementara'), el('p', { class: 'secret' }, password))]);
}
