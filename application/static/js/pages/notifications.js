import { api, query } from '../core/api.js';
import { debounce, el, fmt, icon, isAdmin } from '../core/dom.js';
import { act, badge, button, confirmAction, errorState, facts, loading, modal, pageHead, state, tabs, toast } from '../core/ui.js';
import { markRead, setCount } from '../core/notify.js';
import { dataTable, remote } from '../core/table.js';

const CATEGORY = { kehadiran: 'Kehadiran', nilai: 'Nilai', tugas: 'Tugas', sistem: 'Sistem' };
const PER_PAGE = 20;

/* Satu kotak masuk dengan tiga tampilan. Setiap tindakan disimpan di server, lalu daftar dimuat ulang. */
function inbox() {
  const params = { page: 1, q: '', category: '', unread: '' }, picked = new Set();
  const list = el('ul', { class: 'inbox' }), message = el('div'), pager = el('div', { class: 'pager' }), views = el('div', { class: 'tabs', role: 'tablist' });
  let rows = [];
  const pickAll = el('input', { type: 'checkbox', class: 'check-input', id: 'pilih-semua', onchange: () => { rows.forEach((row) => (pickAll.checked ? picked.add(row.id) : picked.delete(row.id))); paintPicks(); } });
  const pickLabel = el('label', { for: 'pilih-semua', class: 'small' });
  const bulk = (action, label, kind) => button(label, { slim: true, kind, onclick: (event) => {
    const run = () => api.post('/notifications/bulk', { action, items: [...picked].map((id) => ({ id })) });
    if (action === 'delete') confirmAction('Hapus notifikasi', `${picked.size} notifikasi terpilih akan dihapus permanen.`, 'Hapus terpilih', async () => { await run(); picked.clear(); toast('Notifikasi terpilih dihapus.'); refresh(); });
    else act(event.currentTarget, run, (result) => `${result.changed} notifikasi diperbarui.`).then((done) => done && refresh());
  } });
  const chosen = el('div', { class: 'actions' }, bulk('read', 'Tandai dibaca'), bulk('unread', 'Tandai belum dibaca'), bulk('delete', 'Hapus terpilih'));
  const paintPicks = () => {
    for (const box of list.querySelectorAll('input')) box.checked = picked.has(Number(box.value));
    pickAll.checked = rows.length > 0 && rows.every((row) => picked.has(row.id));
    pickAll.indeterminate = !pickAll.checked && picked.size > 0;
    pickLabel.textContent = picked.size ? `${picked.size} dipilih` : 'Pilih semua di halaman ini';
    chosen.hidden = !picked.size;
  };
  const one = (event, run, text) => act(event.currentTarget, run, text).then((done) => done && refresh());
  const line = (row) => el('li', { class: row.read_at ? '' : 'unread', 'data-priority': row.priority },
    el('input', { type: 'checkbox', class: 'check-input', value: String(row.id), 'aria-label': `Pilih ${row.title}`, onchange: (event) => { if (event.target.checked) picked.add(row.id); else picked.delete(row.id); paintPicks(); } }), el('span', { class: 'mark', 'aria-hidden': 'true' }),
    el('div', {}, row.link ? el('a', { class: 'title', href: row.link, onclick: () => markRead(row) }, row.title) : el('span', { class: 'title' }, row.title), el('p', {}, row.body),
      el('div', { class: 'meta' }, ['critical', 'warning'].includes(row.priority) && badge(row.priority, row.priority === 'critical' ? 'Penting' : 'Peringatan'), el('span', {}, CATEGORY[row.category]), el('span', {}, `Dari ${row.source ?? 'Sistem'}`), el('time', { datetime: row.created_at }, fmt.time(row.created_at)), el('span', { class: 'sr-only' }, row.read_at ? 'Sudah dibaca' : 'Belum dibaca'))),
    el('div', { class: 'cell-actions' }, button(row.read_at ? 'Tandai belum dibaca' : 'Tandai dibaca', { kind: 'quiet', slim: true, 'aria-label': `${row.read_at ? 'Tandai belum dibaca' : 'Tandai dibaca'}: ${row.title}`, onclick: (event) => one(event, () => api.put(`/notifications/${row.id}`, { read: !row.read_at })) }),
      el('button', { type: 'button', class: 'icon-button', 'aria-label': `Hapus ${row.title}`, title: 'Hapus', onclick: (event) => one(event, () => api.remove(`/notifications/${row.id}`), 'Notifikasi dihapus.') }, icon('trash'))));

  async function refresh() {
    if (!rows.length) list.replaceChildren(loading(4));
    try {
      const { data, meta } = await api.page(`/notifications${query({ ...params, per_page: PER_PAGE })}`);
      if (!data.length && params.page > 1) { params.page = Math.max(1, meta.pages); refresh(); return; }
      rows = data;
      for (const id of [...picked]) if (!rows.some((row) => row.id === id)) picked.delete(id);
      setCount(meta.counts.unread);
      views.replaceChildren(...[['', 'Semua', 'all'], ['true', 'Belum dibaca', 'unread'], ['false', 'Sudah dibaca', 'read']].map(([value, label, key]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(params.unread === value), onclick: () => { Object.assign(params, { unread: value, page: 1 }); picked.clear(); refresh(); } }, label, el('span', { class: 'tally num' }, meta.counts[key]))));
      list.replaceChildren(...rows.map(line));
      message.replaceChildren(...(rows.length ? [] : [params.q || params.category ? state('Tidak ada yang cocok', 'Ubah kata kunci atau kategori.') : state(params.unread === 'true' ? 'Semua sudah dibaca' : 'Belum ada notifikasi', 'Kabar tentang kehadiran, nilai, dan tugas akan muncul di sini.')]));
      readAll.disabled = !meta.counts.unread;
      clear.disabled = !meta.counts.all;
      const go = (step) => () => { params.page += step; picked.clear(); refresh(); };
      pager.replaceChildren(el('span', {}, `${meta.total} notifikasi`), el('div', { class: 'actions' }, button('Sebelumnya', { slim: true, disabled: meta.page <= 1, onclick: go(-1) }), button('Berikutnya', { slim: true, disabled: meta.page >= meta.pages, onclick: go(1) })));
      pager.hidden = !rows.length;
      paintPicks();
    } catch (error) { rows = []; list.replaceChildren(); message.replaceChildren(errorState(error, refresh)); }
  }
  const readAll = button('Tandai semua dibaca', { slim: true, onclick: (event) => one(event, () => api.post('/notifications/bulk', { action: 'read', all: true }), 'Semua notifikasi ditandai dibaca.') });
  const clear = button('Hapus semua', { slim: true, onclick: () => confirmAction('Hapus semua notifikasi', 'Seluruh notifikasi Anda akan dihapus permanen, termasuk yang tidak tampil di halaman ini. Riwayat alert tetap ada.', 'Hapus semua', async () => { const result = await api.post('/notifications/bulk', { action: 'delete', all: true }); toast(`${result.changed} notifikasi dihapus.`); picked.clear(); refresh(); }) });
  const search = debounce((value) => { Object.assign(params, { q: value, page: 1 }); refresh(); });
  addEventListener('notifikasi', () => { if (list.isConnected) refresh(); });
  refresh();
  return el('div', {}, views, el('section', { class: 'card' },
    el('div', { class: 'toolbar' }, el('input', { type: 'search', placeholder: 'Cari notifikasi', 'aria-label': 'Cari notifikasi', oninput: (event) => search(event.target.value.trim()) }),
      el('select', { 'aria-label': 'Kategori', onchange: (event) => { Object.assign(params, { category: event.target.value, page: 1 }); refresh(); } }, el('option', { value: '' }, 'Semua kategori'), Object.entries(CATEGORY).map(([key, label]) => el('option', { value: key }, label))), readAll, clear),
    el('div', { class: 'toolbar' }, pickAll, pickLabel, chosen), list, message, pager));
}

function emails() {
  const warning = el('p', { class: 'notice warn', hidden: true }, 'SMTP belum diatur di berkas .env. Email menunggu dengan status Pending dan terkirim setelah SMTP aktif.');
  const load = remote('/notifications/deliveries');
  const retry = (row, done) => ['failed', 'retrying'].includes(row.status) && button('Kirim ulang', { slim: true, onclick: async (event) => { if (await act(event.currentTarget, () => api.post(`/notifications/deliveries/${row.id}/retry`), 'Email masuk antrean.')) done(); } });
  const list = dataTable({
    source: async (params) => { const result = await load(params); warning.hidden = result.meta.smtp_configured; return result; },
    searchLabel: 'Cari penerima atau judul', filters: [{ name: 'status', label: 'Semua status', options: [['pending', 'Pending'], ['sent', 'Sent'], ['retrying', 'Retrying'], ['failed', 'Failed']] }],
    columns: [{ label: 'Penerima', lead: true, value: (row) => el('div', {}, el('strong', {}, row.recipient), el('div', { class: 'small muted' }, row.title)) }, { label: 'Status', value: (row) => badge(row.status) }, { label: 'Percobaan', num: true, value: (row) => row.attempts },
      { label: 'Dibuat', sort: 'created_at', value: (row) => fmt.time(row.created_at) }, { label: 'Coba lagi', value: (row) => fmt.time(row.next_attempt_at) }],
    actions: (row) => [button('Riwayat', { kind: 'quiet', slim: true, 'aria-label': `Riwayat email ${row.recipient}`, onclick: async (event) => {
      const data = await act(event.currentTarget, () => api.get(`/notifications/deliveries/${row.id}`));
      if (data) modal('Riwayat pengiriman', [facts([['Penerima', data.recipient], ['Status', badge(data.status)], ['Terkirim', fmt.time(data.sent_at)]]), el('p', {}, data.body), data.logs.length ? el('ul', { class: 'feed small' }, data.logs.map((log) => el('li', {}, badge(log.status), el('div', { class: 'grow' }, `Percobaan ${log.attempt}. ${log.error ?? 'Diterima server email.'}`), fmt.time(log.at)))) : el('p', { class: 'muted' }, 'Belum ada percobaan.')]);
    } }), retry(row, () => list.refresh())],
    empty: ['Belum ada email', 'Email dibuat saat ada alert Critical atau Warning.'],
  });
  return el('div', { class: 'stack' }, warning, list.node);
}

export default async function notifications() {
  const head = pageHead('Notifikasi', 'Terbaru lebih dulu. Suara dan notifikasi browser diatur di halaman Profil.', el('a', { class: 'btn', href: '/profil#preferensi' }, 'Atur suara dan izin'));
  return [head, isAdmin ? tabs([{ key: 'masuk', label: 'Kotak masuk', render: inbox }, { key: 'email', label: 'Pengiriman email', render: emails }]) : inbox()];
}
