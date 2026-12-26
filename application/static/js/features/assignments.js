// Tugas: daftar, formulir, dan pilihan kelas.
import { api } from '../core/api.js';
import { el, fmt, isStudent } from '../core/dom.js';
import { badge, button, confirmAction, modal, toast } from '../core/ui.js';
import { formDialog } from '../core/form.js';
import { dataTable, remote } from '../core/table.js';
import { due } from '../dashboards/student.js';

export const KINDS = [['tugas', 'Tugas'], ['kuis', 'Kuis'], ['praktikum', 'Praktikum'], ['proyek', 'Proyek'], ['presentasi', 'Presentasi']];
const STATUS = [['draf', 'Draf, belum terlihat mahasiswa'], ['aktif', 'Aktif, menerima pengumpulan'], ['ditutup', 'Ditutup']];
export const kindName = Object.fromEntries(KINDS);

export async function assignmentDialog(klass, row, done, meetingId) {
  const [meetings, parts] = await Promise.all([api.get(`/attendance/classes/${klass.id}/meetings`), api.get(`/grades/classes/${klass.id}/components`)]);
  const usable = meetings.filter((item) => item.status !== 'batal');
  if (!usable.length) { toast('Tambahkan pertemuan di kelas ini lebih dulu.', 'warn'); return; }
  const today = new Date().toLocaleDateString('sv-SE'), nearest = usable.filter((item) => item.date <= today).at(-1) ?? usable[0];
  const room = (part) => part.weight - part.planned + (row?.component_id === part.id ? row.weight : 0);
  const week = new Date(Date.now() + 7 * 864e5).toLocaleDateString('sv-SE');
  formDialog(row ? 'Ubah tugas' : `Tugas baru untuk ${klass.label}`, [
    { name: 'title', label: 'Judul', required: true, maxlength: 160, full: true },
    { name: 'meeting_id', label: 'Pertemuan', type: 'select', required: true, options: usable.map((item) => [item.id, `Pertemuan ${item.number}${item.topic ? `, ${item.topic}` : ''}`]) },
    { name: 'kind', label: 'Jenis', type: 'select', required: true, options: KINDS },
    { name: 'description', label: 'Petunjuk pengerjaan', type: 'textarea', maxlength: 5000, full: true },
    { name: 'component_id', label: 'Komponen penilaian', type: 'select', empty: 'Latihan tanpa bobot', options: parts.map((part) => [part.id, `${part.name}, sisa bobot ${fmt.number(room(part))}%`]) },
    { name: 'weight', label: 'Bobot terhadap nilai akhir (%)', inputmode: 'decimal', hint: 'Kosongkan untuk latihan tanpa bobot.' },
    { name: 'due_at', label: 'Batas waktu', type: 'datetime-local', required: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: STATUS },
    { name: 'allow_late', label: 'Terima pengumpulan terlambat', type: 'checkbox' }],
  row ? { ...row, weight: row.weight ? String(row.weight).replace('.', ',') : '', due_at: row.due_at.slice(0, 16) } : { meeting_id: meetingId ?? nearest.id, kind: 'tugas', status: 'aktif', allow_late: true, due_at: `${week}T23:59` },
  async (data) => { await (row ? api.put(`/assignments/${row.id}`, data) : api.post('/assignments', data)); done(); }, { label: row ? 'Simpan' : 'Buat tugas', success: row ? 'Tugas disimpan.' : 'Tugas dibuat.' });
}

/* Memilih kelas lebih dulu bila tugas dibuat dari luar halaman kelas. */
export async function pickClass(title, next) {
  const classes = await api.get('/classes?active=true&per_page=100');
  if (!classes.length) { toast('Belum ada kelas di semester aktif.', 'warn'); return; }
  if (classes.length === 1) { next(classes[0]); return; }
  const dialog = modal(title, el('ul', { class: 'feed' }, classes.map((item) => el('li', {}, el('div', { class: 'grow' }, el('strong', {}, item.label), el('div', { class: 'small muted' }, [item.schedule, `${item.members} peserta`].filter(Boolean).join(', '))), button('Pilih', { slim: true, 'aria-label': `Pilih ${item.label}`, onclick: () => { dialog.close(); next(item); } })))));
}

export function assignmentTable({ classId, initial = {}, showClass = true }) {
  const progress = (row) => (isStudent ? studentStatus(row) : el('span', {}, el('span', { class: 'num' }, `${row.submitted} dari ${row.members}`), row.waiting > 0 && [' ', badge('warning', `${row.waiting} perlu dinilai`)]));
  const list = dataTable({
    source: remote('/assignments', { class_id: classId, active: classId ? undefined : true }), searchLabel: 'Cari tugas', initial,
    filters: isStudent ? [{ name: 'todo', label: 'Semua tugas', options: [['true', 'Belum dikerjakan'], ['false', 'Sudah dikumpulkan']] }]
      : [{ name: 'todo', label: 'Semua tugas', options: [['true', 'Perlu dinilai']] }, { name: 'status', label: 'Semua status', options: STATUS.map(([key, label]) => [key, label.split(',')[0]]) }],
    columns: [{ label: 'Tugas', sort: 'title', lead: true, value: (row) => el('div', {}, el('a', { href: `/tugas/${row.id}` }, row.title), el('div', { class: 'small muted' }, `${showClass ? `${row.class_label}, p` : 'P'}ertemuan ${row.meeting_number}, ${kindName[row.kind].toLowerCase()}`)) },
      { label: 'Bobot', num: true, value: (row) => (row.component_id ? el('span', {}, `${fmt.number(row.weight)}%`, el('div', { class: 'small muted' }, row.component_name)) : el('span', { class: 'muted' }, 'Tanpa bobot')) },
      { label: 'Batas waktu', sort: 'due_at', value: (row) => fmt.time(row.due_at) }, { label: isStudent ? 'Status' : 'Pengumpulan', value: progress }, ...(isStudent ? [] : [{ label: 'Status', value: (row) => badge(row.status) }])],
    empty: isStudent ? ['Belum ada tugas', 'Tugas dari dosen akan muncul di sini.'] : ['Belum ada tugas', 'Buat tugas pada salah satu pertemuan.'],
    actions: isStudent ? undefined : (row) => [button('Ubah', { kind: 'quiet', slim: true, 'aria-label': `Ubah ${row.title}`, onclick: () => assignmentDialog({ id: row.class_id, label: row.class_label }, row, list.refresh) }),
      button('Hapus', { kind: 'quiet', slim: true, 'aria-label': `Hapus ${row.title}`, onclick: () => confirmAction('Hapus tugas', `${row.title} akan dihapus. Tugas yang sudah memiliki pengumpulan tidak bisa dihapus.`, 'Hapus tugas', async () => { await api.remove(`/assignments/${row.id}`); toast('Tugas dihapus.'); list.refresh(); }) })],
  });
  return list;
}

export function studentStatus({ submission, status, due_at: limit }) {
  if (submission?.score !== null && submission?.score !== undefined) return badge('success', `Nilai ${fmt.number(submission.score)}`);
  if (submission?.submitted_at) return badge(submission.late ? 'warning' : 'success', submission.late ? 'Dikumpulkan terlambat' : 'Dikumpulkan');
  return status === 'aktif' ? due({ due_at: limit }) : badge('ditutup');
}
