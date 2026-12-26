// Tab Pertemuan: jadwal, materi, kegiatan, dan tugas setiap pertemuan.
import { api } from '../core/api.js';
import { el, fmt, isStudent } from '../core/dom.js';
import { act, badge, button, confirmAction, state, toast } from '../core/ui.js';
import { formDialog } from '../core/form.js';
import { assignmentDialog } from './assignments.js';

const fields = (row) => [{ name: 'number', label: 'Pertemuan ke', type: 'number', min: 1, max: 32, required: true }, { name: 'date', label: 'Tanggal', type: 'date', required: true }, { name: 'topic', label: 'Materi', maxlength: 160, full: true },
  { name: 'description', label: 'Deskripsi kegiatan', type: 'textarea', maxlength: 1000, full: true },
  { name: 'status', label: 'Status', type: 'select', required: true, options: row?.status === 'berlangsung' ? [['berlangsung', 'Sudah berlangsung'], ['batal', 'Batal']] : [['terjadwal', 'Terjadwal'], ['batal', 'Batal'], ...(row?.status === 'batal' ? [['berlangsung', 'Sudah berlangsung']] : [])] }];

export async function meetingsTab(klass) {
  const [rows, tasks] = await Promise.all([api.get(`/attendance/classes/${klass.id}/meetings`), api.get(`/assignments?class_id=${klass.id}&per_page=100`)]);
  let holder;
  const reload = async () => holder.replaceWith(await meetingsTab(klass));
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
  const add = button('Tambah pertemuan', { kind: 'primary', iconName: 'plus', onclick: () => formDialog('Tambah pertemuan', fields(), { number: (rows.at(-1)?.number ?? 0) + 1, date: today }, async (data) => { await api.post(`/attendance/classes/${klass.id}/meetings`, data); await reload(); }, { label: 'Tambah pertemuan', success: 'Pertemuan ditambahkan.' }) });
  const line = (row) => {
    const own = tasks.filter((task) => task.meeting_id === row.id), late = row.status === 'terjadwal' && row.date < today;
    return el('li', {}, el('div', {}, el('h3', {}, `Pertemuan ${row.number}${row.topic ? `, ${row.topic}` : ''}`), el('div', { class: 'actions small muted' }, fmt.day(row.date), late ? badge('warning', 'Presensi belum diisi') : badge(row.status)),
      row.description && el('p', { class: 'small prose' }, row.description),
      own.length > 0 && el('p', { class: 'small' }, 'Tugas: ', own.flatMap((task, index) => [index > 0 && ', ', el('a', { href: `/tugas/${task.id}` }, task.title), task.status === 'draf' && ' (draf)']))),
    !isStudent && el('div', { class: 'cell-actions' },
      row.status !== 'batal' && row.date <= today && el('a', { class: 'btn slim', href: `/presensi?kelas=${klass.id}&pertemuan=${row.id}`, 'aria-label': `${row.status === 'berlangsung' ? 'Ubah' : 'Isi'} presensi pertemuan ${row.number}` }, row.status === 'berlangsung' ? 'Ubah presensi' : 'Isi presensi'),
      row.status !== 'batal' && button('Buat tugas', { slim: true, 'aria-label': `Buat tugas pertemuan ${row.number}`, onclick: (event) => act(event.currentTarget, () => assignmentDialog(klass, null, reload, row.id)) }),
      button('Ubah', { kind: 'quiet', slim: true, 'aria-label': `Ubah pertemuan ${row.number}`, onclick: () => formDialog(`Ubah pertemuan ${row.number}`, fields(row), row, async (data) => { await api.put(`/attendance/meetings/${row.id}`, data); await reload(); }) }),
      button('Hapus', { kind: 'quiet', slim: true, 'aria-label': `Hapus pertemuan ${row.number}`, onclick: () => confirmAction('Hapus pertemuan', `Pertemuan ${row.number} akan dihapus.`, 'Hapus pertemuan', async () => { await api.remove(`/attendance/meetings/${row.id}`); toast('Pertemuan dihapus.'); await reload(); }) })));
  };
  holder = el('div', { class: 'stack' }, !isStudent && el('div', { class: 'actions' }, add), el('section', { class: 'card' }, rows.length ? el('ul', { class: 'jobs' }, rows.map(line)) : state('Belum ada pertemuan', isStudent ? null : 'Tambahkan pertemuan untuk mulai mengisi presensi dan tugas.')));
  return holder;
}
