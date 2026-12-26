import { api, download } from '../core/api.js';
import { el, isAdmin, person } from '../core/dom.js';
import { act, badge, button, modal, pageHead, secretDialog, toast } from '../core/ui.js';
import { resource } from '../core/resource.js';

const STATUS = [['aktif', 'Aktif'], ['cuti', 'Cuti'], ['lulus', 'Lulus'], ['nonaktif', 'Nonaktif']];

export default async function students() {
  const programs = await api.get('/students/programs');
  const list = resource({
    path: '/students', noun: 'mahasiswa', name: (row) => row.name, editable: isAdmin,
    fields: [
      { name: 'nim', label: 'NIM', required: true, maxlength: 20 }, { name: 'name', label: 'Nama lengkap', required: true, maxlength: 120 },
      { name: 'email', label: 'Email', type: 'email' }, { name: 'phone', label: 'Telepon', type: 'tel', maxlength: 20 },
      { name: 'program', label: 'Program studi', required: true, maxlength: 80 },
      { name: 'entry_year', label: 'Angkatan', type: 'number', min: 1980, max: 2100, required: true, value: new Date().getFullYear() },
      { name: 'status', label: 'Status', type: 'select', required: true, options: STATUS }],
    extra: (row, refresh) => (row.has_account ? [] : [button('Buat akun', { kind: 'quiet', slim: true, 'aria-label': `Buat akun ${row.name}`, onclick: async (event) => {
      const account = await act(event.currentTarget, () => api.post(`/students/${row.id}/account`));
      if (account) { secretDialog(account.username, account.temporary_password); refresh(); }
    } })]),
    table: {
      searchLabel: 'Cari NIM, nama, atau email',
      filters: [{ name: 'status', label: 'Semua status', options: STATUS }, { name: 'program', label: 'Semua program studi', options: programs.map((item) => [item, item]) }],
      columns: [
        { label: 'Nama', sort: 'name', lead: true, value: (row) => person(row, row.email ?? 'Email belum diisi', `/mahasiswa/${row.id}`) }, { label: 'NIM', sort: 'nim', value: (row) => el('span', { class: 'num' }, row.nim) },
        { label: 'Program studi', sort: 'program', value: (row) => row.program }, { label: 'Angkatan', sort: 'entry_year', num: true, value: (row) => row.entry_year },
        { label: 'Status', value: (row) => badge(row.status) }],
      empty: ['Belum ada mahasiswa', isAdmin ? 'Tambahkan satu per satu atau import dari Excel.' : 'Peserta kelas Anda akan muncul di sini.'],
    },
  });
  if (!isAdmin) return [pageHead('Mahasiswa', 'Peserta dari kelas yang Anda ampu.'), list.node];
  return [pageHead('Mahasiswa', null,
    button('Import Excel', { iconName: 'upload', onclick: () => importDialog(list.refresh) }),
    button('Export Excel', { iconName: 'download', onclick: (event) => act(event.currentTarget, () => download('/students/export'), 'Berkas Excel diunduh.') }), list.add), list.node];
}

function importDialog(refresh) {
  const file = el('input', { type: 'file', accept: '.xlsx', class: 'input', id: 'import-file' });
  const result = el('div', { class: 'stack' });
  const check = button('Periksa berkas', { kind: 'primary', onclick: async () => {
    if (!file.files.length) { toast('Pilih berkas Excel terlebih dahulu.', 'warn'); return; }
    const form = new FormData();
    form.append('file', file.files[0]);
    const report = await act(check, () => api.post('/students/import', form));
    if (report) show(report);
  } });
  function show(report) {
    const save = button(`Simpan ${report.valid_rows} mahasiswa`, { kind: 'primary', onclick: async () => {
      const done = await act(save, () => api.post(`/students/import/${report.id}/commit`), (data) => `${data.saved} mahasiswa disimpan.`);
      if (done) { dialog.close(); refresh(); }
    } });
    const bad = report.total_rows - report.valid_rows;
    result.replaceChildren(
      el('p', { class: `notice ${bad ? 'warn' : ''}` }, `${report.valid_rows} dari ${report.total_rows} baris siap disimpan.${bad ? ` ${bad} baris bermasalah akan dilewati.` : ''}`),
      ...(report.errors.length ? [el('ul', { class: 'feed small' }, report.errors.slice(0, 20).map((error) => el('li', {}, el('strong', {}, `Baris ${error.row}`), el('span', { class: 'grow' }, Object.values(error.fields).join(' ')))))] : []),
      ...(report.valid_rows ? [el('footer', {}, save)] : []));
  }
  file.addEventListener('change', () => result.replaceChildren());
  const dialog = modal('Import mahasiswa', [
    el('p', {}, 'Unduh template, isi datanya, lalu unggah. Data belum tersimpan sampai Anda menyetujui hasil pemeriksaan.'),
    el('div', { class: 'field' }, el('label', { for: 'import-file' }, 'Berkas Excel (.xlsx, maksimal 5 MB)'), file),
    el('footer', {}, button('Unduh template', { iconName: 'download', onclick: (event) => act(event.currentTarget, () => download('/students/import/template')) }), check), result]);
}
