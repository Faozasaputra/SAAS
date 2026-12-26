import { api } from '../core/api.js';
import { el, fmt, isStudent } from '../core/dom.js';
import { act, badge, button, facts, fail, modal, pageHead } from '../core/ui.js';
import { formDialog } from '../core/form.js';
import { dataTable, remote } from '../core/table.js';

export default async function alerts() {
  const resolve = (row, done) => formDialog('Selesaikan alert', [{ name: 'note', label: 'Catatan penanganan', maxlength: 255, full: true, hint: 'Contoh: mahasiswa sudah dihubungi.' }], {}, async (data) => { await api.post(`/alerts/${row.id}/resolve`, data); done(); }, { label: 'Selesaikan', success: 'Alert diselesaikan.' });
  const controls = (row, done) => (isStudent || row.status === 'resolved' ? [] : [
    row.status === 'active' && button('Tandai diketahui', { slim: true, onclick: async (event) => { if (await act(event.currentTarget, () => api.post(`/alerts/${row.id}/acknowledge`), 'Alert ditandai diketahui.')) done(); } }),
    button('Selesaikan', { slim: true, onclick: () => resolve(row, done) })]);
  const detail = (row) => {
    const close = () => { dialog.close(); list.refresh(); };
    const dialog = modal(row.title, [el('div', { class: 'actions' }, badge(row.priority), badge(row.status)), el('p', {}, row.message),
      facts([['Kelas', row.class_label], ['Pertama terdeteksi', fmt.time(row.created_at)], ['Terakhir terdeteksi', fmt.time(row.last_seen_at)], ['Jumlah deteksi', `${row.occurrences} kali`],
        ['Diketahui oleh', row.acknowledged_by && `${row.acknowledged_by}, ${fmt.time(row.acknowledged_at)}`], ['Selesai', row.resolved_at && `${row.resolved_by ?? 'Otomatis'}, ${fmt.time(row.resolved_at)}`], ['Catatan', row.resolution_note]].filter(([, value]) => value)),
      el('footer', {}, controls(row, close))]);
  };
  const list = dataTable({
    source: remote('/alerts'), searchLabel: 'Cari alert', initial: { open: 'true' },
    filters: [{ name: 'open', label: 'Terbuka dan riwayat', options: [['true', 'Masih terbuka'], ['false', 'Riwayat selesai']] },
      { name: 'priority', label: 'Semua prioritas', options: [['critical', 'Critical'], ['warning', 'Warning'], ['information', 'Information'], ['recovery', 'Recovery']] },
      { name: 'status', label: 'Semua status', options: [['active', 'Active'], ['acknowledged', 'Acknowledged'], ['resolved', 'Resolved']] }],
    columns: [{ label: 'Alert', lead: true, value: (row) => el('div', {}, el('button', { type: 'button', class: 'link', onclick: () => detail(row) }, row.title), el('div', { class: 'small muted' }, row.message)) },
      { label: 'Prioritas', value: (row) => badge(row.priority) }, { label: 'Status', value: (row) => badge(row.status) }, { label: 'Terdeteksi', sort: 'last_seen_at', value: (row) => fmt.time(row.last_seen_at) }],
    actions: isStudent ? undefined : (row) => controls(row, () => list.refresh()),
    empty: ['Tidak ada alert', 'Sistem memeriksa kondisi secara berkala.'],
  });
  const id = new URLSearchParams(location.search).get('id');
  if (id) api.get(`/alerts/${Number(id)}`).then(detail).catch(fail);
  return [pageHead('Alert', isStudent ? 'Peringatan tentang kehadiran dan nilai Anda.' : 'Alert tertutup otomatis saat kondisinya pulih.'), list.node];
}
