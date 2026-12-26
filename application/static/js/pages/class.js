import { api } from '../core/api.js';
import { el, isAdmin, isStudent, person } from '../core/dom.js';
import { act, badge, button, confirmAction, facts, modal, pageHead, presence, state, tabs, toast } from '../core/ui.js';
import { dataTable, remote } from '../core/table.js';
import { assignmentDialog, assignmentTable } from '../features/assignments.js';
import { importDialog } from '../features/files.js';
import { gradesTab } from '../features/grades.js';
import { meetingsTab } from '../features/meetings.js';

const cell = (label, content, className = '') => el('td', { 'data-label': label, class: className }, content);

export default async function classPage(id) {
  const klass = await api.get(`/classes/${id}`);
  const items = [
    !isStudent && { key: 'peserta', label: 'Peserta', render: () => members(klass) },
    { key: 'pertemuan', label: 'Pertemuan', render: () => meetingsTab(klass) },
    { key: 'tugas', label: 'Tugas', render: () => assignments(klass) },
    { key: 'nilai', label: 'Nilai', render: () => gradesTab(klass) },
    { key: 'kehadiran', label: 'Rekap kehadiran', render: () => recap(klass) }].filter(Boolean);
  return [pageHead(klass.label, `${klass.course_code}, ${klass.credits} SKS, ${klass.semester_name}`),
    el('div', { class: 'stack' }, el('section', { class: 'card pad' }, facts([['Dosen pengampu', klass.lecturer_name], ['Jadwal', klass.schedule], ['Ruang', klass.room], ['Peserta', `${klass.members} dari ${klass.capacity}`]])), tabs(items))];
}

function assignments(klass) {
  const list = assignmentTable({ classId: klass.id, showClass: false });
  return el('div', { class: 'stack' }, !isStudent && el('div', { class: 'actions' }, button('Buat tugas', { kind: 'primary', iconName: 'plus', onclick: (event) => act(event.currentTarget, () => assignmentDialog(klass, null, list.refresh)) })), list.node);
}

function members(klass) {
  const list = dataTable({
    source: remote('/enrollments', { class_id: klass.id }), searchLabel: 'Cari NIM atau nama', perPage: 50,
    columns: [{ label: 'Nama', sort: 'name', lead: true, value: (row) => person(row, null, `/mahasiswa/${row.student_id}`) }, { label: 'Angkatan', num: true, value: (row) => row.entry_year }, { label: 'Program studi', value: (row) => row.program }, { label: 'Status', value: (row) => badge(row.status) }],
    empty: ['Belum ada peserta', isAdmin ? 'Daftarkan mahasiswa ke kelas ini.' : null],
    actions: isAdmin && ((row) => [button('Keluarkan', { kind: 'quiet', slim: true, 'aria-label': `Keluarkan ${row.name}`, onclick: () => confirmAction('Keluarkan peserta', `${row.name} akan dikeluarkan dari ${klass.label}.`, 'Keluarkan peserta', async () => { await api.remove(`/enrollments/${row.id}`); toast(`${row.name} dikeluarkan.`); list.refresh(); }) })]),
  });
  return el('div', { class: 'stack' }, isAdmin && el('div', { class: 'actions' }, button('Daftarkan mahasiswa', { kind: 'primary', iconName: 'plus', onclick: () => enrollDialog(klass, list.refresh) })), list.node);
}

function enrollDialog(klass, refresh) {
  const chosen = new Map();
  const save = button('Daftarkan', { kind: 'primary', disabled: true, onclick: async () => {
    const done = await act(save, () => api.post('/enrollments', { class_id: klass.id, items: [...chosen.keys()].map((id) => ({ student_id: id })) }), (data) => `${data.enrolled} mahasiswa didaftarkan.`);
    if (done) { dialog.close(); refresh(); }
  } });
  const paint = () => { save.disabled = !chosen.size; save.textContent = chosen.size ? `Daftarkan ${chosen.size} mahasiswa` : 'Daftarkan'; };
  const list = dataTable({
    source: remote('/enrollments/candidates', { class_id: klass.id }), searchLabel: 'Cari NIM atau nama', perPage: 8,
    columns: [{ label: 'Pilih', value: (row) => el('input', { type: 'checkbox', 'aria-label': `Pilih ${row.name}`, checked: chosen.has(row.id), onchange: (event) => { if (event.target.checked) chosen.set(row.id, row); else chosen.delete(row.id); paint(); } }) },
      { label: 'Nama', value: (row) => row.name }, { label: 'NIM', value: (row) => row.nim }, { label: 'Program studi', value: (row) => row.program }],
    empty: ['Tidak ada kandidat', 'Semua mahasiswa aktif sudah mengambil mata kuliah ini.'],
  });
  const dialog = modal(`Daftarkan ke ${klass.label}`, [list.node, el('footer', {}, button('Batal', { onclick: () => dialog.close() }), save)], { wide: true });
}

async function recap(klass) {
  const rows = await api.get(`/attendance?class_id=${klass.id}`);
  let holder;
  const reload = async () => holder.replaceWith(await recap(klass));
  holder = el('section', { class: 'card' }, !isStudent && el('div', { class: 'toolbar' }, el('a', { class: 'btn slim', href: `/presensi?kelas=${klass.id}` }, 'Buka daftar hadir'), button('Isi dari berkas', { slim: true, iconName: 'upload', onclick: () => importDialog('presensi', klass, reload) })),
    rows.length ? recapTable(rows) : state('Belum ada peserta'));
  return holder;
}

function recapTable(rows) {
  const labels = [['Nama'], ['Pertemuan', 'num'], ['Hadir', 'num'], ['Izin', 'num'], ['Sakit', 'num'], ['Alpa', 'num'], ['Kehadiran', 'num']];
  return el('div', { class: 'table-wrap' }, el('table', { class: 'cards' }, el('thead', {}, el('tr', {}, labels.map(([label, className]) => el('th', { scope: 'col', class: className }, label)))),
    el('tbody', {}, rows.map((row) => el('tr', {}, cell('Nama', person(row), 'cell-lead'), ['held', 'present', 'izin', 'sakit', 'alpa'].map((key, index) => cell(labels[index + 1][0], row[key], 'num')), cell('Kehadiran', presence(row), 'num'))))));
}
